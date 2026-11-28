import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { api } from "../auth.js";
import Avatar from "../components/Avatar.jsx";
import { Field } from "../components/Modal.jsx";
import "../components/Modal.css";
import "./pages.css";
import "./Settings.css";

const ROLE_LABELS = {
  super_admin: "Super admin",
  shop_owner: "Shop owner",
  staff: "Staff",
  shop_rider: "Shop rider",
  customer: "Customer",
};

const PASSWORD_RULES = [
  { id: "length", label: "At least 6 characters", test: (p) => p.length >= 6 },
  { id: "letter", label: "Contains a letter", test: (p) => /[A-Za-z]/.test(p) },
  { id: "number", label: "Contains a number", test: (p) => /\d/.test(p) },
];

function passwordErrors({ current, next, confirm }, { requireAll = true } = {}) {
  const errors = {};
  if (requireAll && !current) errors.current = "Enter your current password.";
  if (requireAll && !next) errors.next = "Enter a new password.";
  else if (next) {
    for (const rule of PASSWORD_RULES) {
      if (!rule.test(next)) {
        errors.next = "Meet all the password rules below.";
        break;
      }
    }
    if (!errors.next && current && next === current) {
      errors.next = "New password must be different from your current password.";
    }
  }
  if (requireAll && !confirm) errors.confirm = "Confirm your new password.";
  else if (confirm && next && confirm !== next) errors.confirm = "Passwords don't match.";
  else if (requireAll && next && confirm !== next) errors.confirm = "Passwords don't match.";
  return errors;
}

function profileErrors(values) {
  const errors = {};
  if (!values.full_name.trim()) errors.full_name = "Enter your full name.";
  if (!values.email.trim()) errors.email = "Enter an email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = "Enter a valid email address.";
  const digits = values.phone.replace(/\D/g, "");
  if (!values.phone.trim()) errors.phone = "Enter a phone number.";
  else if (digits.length < 9 || digits.length > 15) errors.phone = "Enter a valid phone number.";
  return errors;
}

const PASSWORD_SIGNOUT_SEC = 5;

export default function Settings() {
  const { user, token, onUserUpdate, onSignOut } = useOutletContext();
  const [toast, setToast] = useState(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!toast) return undefined;
    if (toast.kind === "password") {
      const started = Date.now();
      const tick = setInterval(() => {
        const left = Math.max(0, PASSWORD_SIGNOUT_SEC - Math.floor((Date.now() - started) / 1000));
        setToast((current) => (current?.id === toast.id ? { ...current, secondsLeft: left } : current));
        if (left <= 0) {
          clearInterval(tick);
          onSignOut?.();
        }
      }, 250);
      return () => clearInterval(tick);
    }
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast?.id, toast?.kind, onSignOut]);

  const showToast = (message) => setToast({ id: Date.now(), message });
  const onPasswordChanged = () => {
    setSigningOut(true);
    setToast({ id: Date.now(), kind: "password", secondsLeft: PASSWORD_SIGNOUT_SEC });
  };

  return (
    <section className={`page settings${signingOut ? " is-signing-out" : ""}`}>
      <header className="page__header">
        <h1 className="page__title">Settings</h1>
        <p className="page__subtitle">Your profile and password, in one place.</p>
      </header>

      <div className="settings__stack">
        <ProfileSection user={user} token={token} onUserUpdate={onUserUpdate} locked={signingOut} onDone={showToast} />
        <PasswordSection user={user} token={token} locked={signingOut} onDone={onPasswordChanged} />
      </div>

      {toast && (
        <div
          key={toast.id}
          className={`settings-toast${toast.kind === "password" ? " settings-toast--signout" : ""}`}
          role="status"
          style={toast.kind === "password" ? { "--signout-ms": `${PASSWORD_SIGNOUT_SEC}s` } : undefined}
        >
          <span className="settings-toast__icon" aria-hidden="true">
            <CheckIcon />
          </span>
          <span className="settings-toast__copy">
            <strong>{toast.kind === "password" ? "Password updated" : toast.message}</strong>
            {toast.kind === "password" && (
              <span>
                Signing you out in {toast.secondsLeft ?? PASSWORD_SIGNOUT_SEC}s so you can sign in with the new
                password.
              </span>
            )}
          </span>
          {toast.kind === "password" && <span className="settings-toast__timer" aria-hidden="true" />}
        </div>
      )}
    </section>
  );
}

function PasswordSection({ user, token, onDone, locked = false }) {
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");

  const rules = useMemo(
    () =>
      PASSWORD_RULES.map((rule) => ({
        ...rule,
        met: rule.test(values.next),
      })),
    [values.next]
  );
  const matchMet = Boolean(values.next && values.confirm && values.next === values.confirm);

  const setField = (name, value) => {
    const next = { ...values, [name]: value };
    setValues(next);
    setErrors(passwordErrors(next, { requireAll: submitted }));
    if (serverError) setServerError("");
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const found = passwordErrors(values, { requireAll: true });
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    setServerError("");
    try {
      await api(`/api/users/${user.id}/password`, {
        token,
        method: "PUT",
        body: {
          currentPassword: values.current,
          newPassword: values.next,
          confirmPassword: values.confirm,
        },
      });
      setValues({ current: "", next: "", confirm: "" });
      setShow({ current: false, next: false, confirm: false });
      setErrors({});
      setSubmitted(false);
      onDone();
    } catch (error) {
      const message = error.message || "Couldn't update your password.";
      setServerError(message);
      if (error.status === 401 || /current password/i.test(message)) {
        setErrors((prev) => ({ ...prev, current: "Current password is incorrect." }));
      } else if (/do not match|don't match|confirmation/i.test(message)) {
        setErrors((prev) => ({ ...prev, confirm: "Passwords don't match." }));
      } else if (/different from your current/i.test(message)) {
        setErrors((prev) => ({ ...prev, next: "New password must be different from your current password." }));
      } else if (/letter and a number|at least 6/i.test(message)) {
        setErrors((prev) => ({ ...prev, next: message }));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="settings-card" onSubmit={onSubmit} noValidate>
      <header className="settings-card__head">
        <div className="settings-card__icon" aria-hidden="true">
          <LockIcon />
        </div>
        <div>
          <h2 className="settings-card__title">Password</h2>
          <p className="settings-card__lead">Current password first, then your new one.</p>
        </div>
      </header>

      {serverError && (
        <div className="settings-alert" role="alert">
          <AlertIcon />
          <span>{serverError}</span>
        </div>
      )}

      <Field
        id="settings-current-password"
        label="Current password"
        error={errors.current}
        icon={<LockIcon />}
        trailing={
          <TogglePassword show={show.current} onToggle={() => setShow((s) => ({ ...s, current: !s.current }))} />
        }
      >
        <input
          type={show.current ? "text" : "password"}
          autoComplete="current-password"
          value={values.current}
          onChange={(event) => setField("current", event.target.value)}
        />
      </Field>

      <div className="settings-card__grid">
        <Field
          id="settings-new-password"
          label="New password"
          error={errors.next}
          icon={<LockIcon />}
          trailing={<TogglePassword show={show.next} onToggle={() => setShow((s) => ({ ...s, next: !s.next }))} />}
        >
          <input
            type={show.next ? "text" : "password"}
            autoComplete="new-password"
            value={values.next}
            onChange={(event) => setField("next", event.target.value)}
          />
        </Field>

        <Field
          id="settings-confirm-password"
          label="Confirm new password"
          error={errors.confirm}
          hint={!errors.confirm && matchMet ? "Matches your new password." : undefined}
          icon={<LockIcon />}
          trailing={
            <TogglePassword show={show.confirm} onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))} />
          }
        >
          <input
            type={show.confirm ? "text" : "password"}
            autoComplete="new-password"
            value={values.confirm}
            onChange={(event) => setField("confirm", event.target.value)}
          />
        </Field>
      </div>

      <ul className="pw-rules" aria-label="Password rules">
        {rules.map((rule) => (
          <li key={rule.id} className={rule.met ? "is-met" : ""}>
            <RuleDot met={rule.met} />
            <span>{rule.label}</span>
          </li>
        ))}
        <li className={matchMet ? "is-met" : ""}>
          <RuleDot met={matchMet} />
          <span>Passwords match</span>
        </li>
      </ul>

      <div className="settings-card__actions">
        <button type="submit" className="settings-btn settings-btn--primary" disabled={saving || locked}>
          {saving ? <span className="settings-spinner" aria-hidden="true" /> : null}
          {saving ? "Updating…" : locked ? "Signing you out…" : "Update password"}
        </button>
      </div>
    </form>
  );
}

function ProfileSection({ user, token, onUserUpdate, onDone, locked = false }) {
  const fileRef = useRef(null);
  const previewUrl = useRef("");
  const initial = {
    full_name: user.full_name ?? "",
    email: user.email ?? "",
    phone: user.phone ?? "",
  };
  const [values, setValues] = useState(initial);
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");

  useEffect(() => {
    setValues({
      full_name: user.full_name ?? "",
      email: user.email ?? "",
      phone: user.phone ?? "",
    });
    setPhoto(null);
    setErrors({});
    setSubmitted(false);
    setServerError("");
  }, [user.id, user.full_name, user.email, user.phone, user.profile_image]);

  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    []
  );

  const preview = photo?.url || user.profile_image;
  const changes = {};
  if (values.full_name.trim() !== (user.full_name ?? "")) changes.full_name = values.full_name.trim();
  if (values.email.trim().toLowerCase() !== (user.email ?? "").toLowerCase()) changes.email = values.email.trim();
  if (values.phone.trim() !== (user.phone ?? "")) changes.phone = values.phone.trim();
  const dirty = Object.keys(changes).length > 0 || Boolean(photo?.file);

  const setField = (name, value) => {
    const next = { ...values, [name]: value };
    setValues(next);
    if (submitted) setErrors(profileErrors(next));
    if (serverError) setServerError("");
  };

  const pickPhoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setServerError("Choose an image file for your profile picture.");
      return;
    }
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    const url = URL.createObjectURL(file);
    previewUrl.current = url;
    setPhoto({ file, url });
    setServerError("");
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const found = profileErrors(values);
    setErrors(found);
    if (Object.keys(found).length || !dirty) return;

    setSaving(true);
    setServerError("");
    try {
      let updated;
      if (photo?.file) {
        const form = new FormData();
        for (const [key, value] of Object.entries(changes)) form.append(key, value);
        form.append("profile_image", photo.file);
        updated = await api(`/api/users/${user.id}`, { token, method: "PUT", body: form });
      } else {
        updated = await api(`/api/users/${user.id}`, { token, method: "PUT", body: changes });
      }
      onUserUpdate(updated);
      setPhoto(null);
      if (previewUrl.current) {
        URL.revokeObjectURL(previewUrl.current);
        previewUrl.current = "";
      }
      setErrors({});
      setSubmitted(false);
      onDone("Profile saved.");
    } catch (error) {
      setServerError(error.message);
      if (error.status === 409) setErrors((prev) => ({ ...prev, email: "This email is already in use." }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="settings-card" onSubmit={onSubmit} noValidate>
      <header className="settings-card__head">
        <div className="settings-card__icon" aria-hidden="true">
          <PersonIcon />
        </div>
        <div>
          <h2 className="settings-card__title">Profile</h2>
          <p className="settings-card__lead">Photo, name, email and account details.</p>
        </div>
      </header>

      {serverError && (
        <div className="settings-alert" role="alert">
          <AlertIcon />
          <span>{serverError}</span>
        </div>
      )}

      <div className="settings-photo">
        <Avatar
          key={preview || "none"}
          user={{ ...user, full_name: values.full_name || user.full_name, profile_image: preview }}
          size="xl"
        />
        <div className="settings-photo__copy">
          <strong>Profile picture</strong>
          <p>Clear square photo · PNG or JPG</p>
          <div className="settings-photo__actions">
            <button type="button" className="settings-btn" onClick={() => fileRef.current?.click()} disabled={saving || locked}>
              {photo ? "Change photo" : user.profile_image ? "Replace photo" : "Upload photo"}
            </button>
            {photo && (
              <button
                type="button"
                className="settings-btn settings-btn--ghost"
                onClick={() => {
                  if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
                  previewUrl.current = "";
                  setPhoto(null);
                }}
                disabled={saving || locked}
              >
                Remove
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
        </div>
      </div>

      <div className="settings-card__grid settings-card__grid--profile">
        <Field id="settings-name" label="Full name" error={errors.full_name} icon={<PersonIcon />}>
          <input
            type="text"
            autoComplete="name"
            value={values.full_name}
            onChange={(event) => setField("full_name", event.target.value)}
          />
        </Field>
        <Field id="settings-phone" label="Phone number" error={errors.phone} icon={<PhoneIcon />}>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(event) => setField("phone", event.target.value)}
          />
        </Field>
        <Field id="settings-email" label="Email address" error={errors.email} icon={<MailIcon />}>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            value={values.email}
            onChange={(event) => setField("email", event.target.value)}
          />
        </Field>
      </div>

      <dl className="settings-facts">
        <div>
          <dt>Role</dt>
          <dd>{ROLE_LABELS[user.role] || user.role}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <span className={`settings-pill${user.is_active ? " is-on" : ""}`}>
              {user.is_active ? "Active" : "Inactive"}
            </span>
          </dd>
        </div>
      </dl>

      <div className="settings-card__actions">
        <button type="submit" className="settings-btn settings-btn--primary" disabled={saving || locked || !dirty}>
          {saving ? <span className="settings-spinner" aria-hidden="true" /> : null}
          {saving ? "Saving…" : locked ? "Signing you out…" : "Save profile"}
        </button>
      </div>
    </form>
  );
}

function TogglePassword({ show, onToggle }) {
  return (
    <button
      type="button"
      className="field__toggle"
      onClick={onToggle}
      aria-label={show ? "Hide password" : "Show password"}
      tabIndex={-1}
    >
      {show ? <EyeOffIcon /> : <EyeIcon />}
    </button>
  );
}

function RuleDot({ met }) {
  return (
    <span className="pw-rules__dot" aria-hidden="true">
      {met ? <CheckTinyIcon /> : null}
    </span>
  );
}

const svg = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

function LockIcon() {
  return (
    <svg {...svg}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg {...svg}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg {...svg}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 7 9-7" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg {...svg}>
      <path d="M7 3h4l1 5-3 2a12 12 0 0 0 5 5l2-3 5 1v4a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2z" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg {...svg}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg {...svg}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17.8 17.8 0 0 1-3.3 4.3" />
      <path d="M6.1 6.1A17.5 17.5 0 0 0 2 12s3.5 7 10 7a10.3 10.3 0 0 0 4.3-.9" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg {...svg}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function CheckTinyIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

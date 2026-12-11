import { useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id: string;
  autoComplete: string;
}

interface AccountPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onPasswordChanged: () => void;
}

function PasswordField({
  label,
  value,
  onChange,
  id,
  autoComplete,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input
          className="input input-has-right"
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="input-icon-right"
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          onClick={() => setVisible((prev) => !prev)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export function AccountPage({ onNotify, onPasswordChanged }: AccountPageProps) {
  const { user, token, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  if (!user || !token) {
    return null;
  }

  const authToken = token;

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError('');
    setSaving(true);

    try {
      await updateProfile(name);
      onNotify('success', 'Your profile has been updated.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not update profile'
      );
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError('');

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Your new password must contain at least 8 characters.');
      return;
    }

    if (new TextEncoder().encode(newPassword).length > 72) {
      setPasswordError(
        'Your new password is too long. Please choose a shorter password.'
      );
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError('Choose a different password.');
      return;
    }

    setChanging(true);

    try {
      await api.changePassword(authToken, {
        currentPassword,
        newPassword,
      });
      onPasswordChanged();
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Could not change password'
      );
    } finally {
      setChanging(false);
    }
  }

  return (
    <section className="account-page">
      <div className="account-intro">
        <p className="section-kicker">YOUR EVENTORA</p>
        <h1>Account settings</h1>
        <p>Manage your personal information and keep your account secure.</p>
      </div>

      <div className="account-grid">
        <section className="account-panel">
          <div className="account-panel-heading">
            <UserRound size={24} />
            <div>
              <h2>Personal information</h2>
              <p>Update how your name appears in Eventora.</p>
            </div>
          </div>

          <form onSubmit={saveProfile} className="flex flex-col gap-5">
            <div className="field">
              <label htmlFor="account-name">Full name</label>
              <input
                className="input"
                id="account-name"
                autoComplete="name"
                maxLength={100}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="account-email">Email address</label>
              <input
                className="input"
                id="account-email"
                value={user.email}
                readOnly
              />
              <p className="account-hint">
                Your email is used to sign in and cannot be changed here.
              </p>
            </div>

            <div className="account-role">
              <ShieldCheck size={17} /> Account type:{' '}
              <strong>
                {user.role === 'admin' ? 'Administrator' : 'Member'}
              </strong>
            </div>

            {profileError && (
              <p className="alert alert-error" role="alert">
                {profileError}
              </p>
            )}

            <button
              type="submit"
              className="btn btn-primary self-start"
              disabled={saving || changing || name.trim() === user.name}
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </section>

        <section className="account-panel">
          <div className="account-panel-heading">
            <LockKeyhole size={24} />
            <div>
              <h2>Change password</h2>
              <p>Choose a strong password unique to Eventora.</p>
            </div>
          </div>

          <form onSubmit={changePassword} className="flex flex-col gap-5">
            <PasswordField
              label="Current password"
              id="current-password"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
            />

            <PasswordField
              label="New password"
              id="new-password"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
            />

            <PasswordField
              label="Confirm new password"
              id="confirm-password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
            />

            <p className="account-hint">
              At least 8 characters. You’ll be asked to sign in again on this
              device after changing your password.
            </p>

            {passwordError && (
              <p className="alert alert-error" role="alert">
                {passwordError}
              </p>
            )}

            <button
              type="submit"
              className="btn btn-primary self-start"
              disabled={changing || saving}
            >
              {changing ? 'Updating…' : 'Update password'}
            </button>
          </form>
        </section>
      </div>
    </section>
  );
}
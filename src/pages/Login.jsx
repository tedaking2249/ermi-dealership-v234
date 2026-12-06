import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidEthiopianPhone, sanitizePhoneInput } from '../utils/phoneValidation';
import './Login.css';
import './LoginTabs.css';
import './PasswordReset.css';

const emptyForm = { name: '', email: '', password: '', phone: '' };

// Phone-first accounts: the server still stores an email, so when the person leaves email blank
// we keep a private placeholder built from the phone number. It is never shown in the app.
const PHONE_EMAIL_DOMAIN = 'phone.ermi.invalid';
const phoneToEmail = (phone) => 'p' + phone + '@' + PHONE_EMAIL_DOMAIN;
const PHONE_RE = /^(09|07)\d{8}$/;


function Login() {
  const { login, register } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'phone' ? sanitizePhoneInput(value) : value,
    }));
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const phoneValue = form.phone.trim();
    if (isRegister && !(phoneValue !== '' && isValidEthiopianPhone(phoneValue))) {
      setError(t('phone.invalid'));
      return;
    }
    setSubmitting(true);

    let result;
    if (isRegister) {
      const cleanEmail = form.email.trim();
      result = await register({ ...form, phone: phoneValue, email: cleanEmail ? cleanEmail : phoneToEmail(phoneValue) });
    } else {
      const idValue = form.email.trim();
      result = await login(PHONE_RE.test(idValue) ? phoneToEmail(idValue) : idValue, form.password);
    }

    setSubmitting(false);

    if (result.success) {
      try {
        sessionStorage.setItem('ermi_welcome', JSON.stringify({ name: result.user.name, mode: isRegister ? 'register' : 'login', at: Date.now() }));
      } catch { /* ignore */ }
      window.dispatchEvent(new Event('ermi:welcome'));
      navigate(result.user.role === 'admin' ? '/dealer/dashboard' : '/');
    } else {
      setError(result.error);
    }
  };

  return (
    <div className="login-page">
      <form className="login-form" onSubmit={handleSubmit}>
        <h1>{isRegister ? 'Create account' : 'Login'}</h1>
        <p className="login-subtitle">
          {isRegister
            ? 'Join Ermi Dealership to save cars, book test drives and chat with us'
            : 'Sign in to your Ermi Dealership account'}
        </p>

        <div className="login-tabs">
          <button
            type="button"
            className={`login-tab ${!isRegister ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`login-tab ${isRegister ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Create account
          </button>
        </div>

        {error && <p className="login-error">{error}</p>}

        {isRegister && (
          <label>
            Full name
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              minLength={2}
              required
            />
          </label>
        )}

        {isRegister && (
          <label>
            Phone number
            <input
              type="tel"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              maxLength={10}
              inputMode="numeric"
              pattern="^(09|07)\d{8}$"
              placeholder="09XXXXXXXX"
              required
            />
          </label>
        )}

        {isRegister ? (
          <label>
            Email (optional)
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
            />
          </label>
        ) : (
          <label>
            Phone number or email
            <input
              type="text"
              name="email"
              value={form.email}
              onChange={handleChange}
              autoComplete="username"
              required
            />
          </label>
        )}

        <label>
          Password
          <input
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            minLength={isRegister ? 8 : undefined}
            required
          />
          {isRegister && <span className="login-field-hint">At least 8 characters</span>}
        </label>

        {!isRegister && (
          <Link to="/forgot-password" className="login-forgot">Forgot password?</Link>
        )}

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Please wait...' : isRegister ? 'Create account' : 'Sign In'}
        </button>

      </form>
    </div>
  );
}

export default Login;
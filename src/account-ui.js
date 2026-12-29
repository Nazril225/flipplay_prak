/**
 * FlipPlay — UI akun dan dialog autentikasi (Modul 6 Tahap 2).
 *
 * Menangani tombol Masuk/Daftar, tab login/register, validasi klien,
 * pemetaan error validasi Laravel 422, status pengguna di navbar
 * desktop/mobile, serta dialog yang aksesibel (Escape, backdrop, fokus).
 */

(function (global) {
  'use strict';

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let session = null;
  let els = null;
  let authMode = 'login';
  let authBusy = false;
  let logoutBusy = false;
  let authTrigger = null;

  const FIELD_DEFINITIONS = {
    login: [
      { name: 'email', inputId: 'auth-login-email', errorId: 'auth-login-email-error' },
      { name: 'password', inputId: 'auth-login-password', errorId: 'auth-login-password-error' }
    ],
    register: [
      { name: 'name', inputId: 'auth-register-name', errorId: 'auth-register-name-error' },
      { name: 'email', inputId: 'auth-register-email', errorId: 'auth-register-email-error' },
      {
        name: 'password',
        inputId: 'auth-register-password',
        errorId: 'auth-register-password-error'
      },
      {
        name: 'password_confirmation',
        inputId: 'auth-register-password-confirmation',
        errorId: 'auth-register-password-confirmation-error'
      }
    ]
  };

  function byId(id) {
    return global.document.getElementById(id);
  }

  function showElement(element, show, displayClass) {
    if (!element) return;

    if (show) {
      element.classList.remove('hidden');
      if (displayClass) element.classList.add(displayClass);
    } else {
      element.classList.add('hidden');
      if (displayClass) element.classList.remove(displayClass);
    }
  }

  function roleLabel(role) {
    if (role === 'creator') return 'Creator';
    if (role === 'user') return 'Pengguna';
    return typeof role === 'string' && role.trim() !== '' ? role.trim() : 'Pengguna';
  }

  function collectElements() {
    const ids = [
      'account-desktop-guest',
      'account-desktop-user',
      'account-desktop-name',
      'account-desktop-role',
      'account-desktop-logout',
      'account-mobile-guest',
      'account-mobile-user',
      'account-mobile-name',
      'account-mobile-role',
      'account-mobile-logout',
      'account-notice',
      'auth-dialog',
      'auth-dialog-description',
      'auth-close',
      'auth-tab-login',
      'auth-tab-register',
      'auth-feedback',
      'auth-login-form',
      'auth-login-submit',
      'auth-register-form',
      'auth-register-submit'
    ];

    const elements = {};
    const missing = [];

    ids.forEach((id) => {
      const element = byId(id);
      if (element) elements[id] = element;
      else missing.push(id);
    });

    elements.forms = {};

    Object.keys(FIELD_DEFINITIONS).forEach((mode) => {
      const form = byId(mode === 'login' ? 'auth-login-form' : 'auth-register-form');
      const fields = FIELD_DEFINITIONS[mode].map((definition) => {
        const input = byId(definition.inputId);
        const errorElement = byId(definition.errorId);
        if (!input) missing.push(definition.inputId);
        if (!errorElement) missing.push(definition.errorId);
        return {
          name: definition.name,
          input,
          errorElement
        };
      });
      if (!form) missing.push(mode === 'login' ? 'auth-login-form' : 'auth-register-form');
      elements.forms[mode] = { form, fields };
    });

    if (missing.length > 0) {
      console.warn('[FlipPlay] Elemen UI akun tidak ditemukan:', missing);
      return null;
    }

    return elements;
  }

  function setNotice(kind, message) {
    if (!els || !els['account-notice']) return;

    const notice = els['account-notice'];
    const text = typeof message === 'string' ? message.trim() : '';

    if (!text) {
      showElement(notice, false, 'block');
      notice.textContent = '';
      return;
    }

    if (kind === 'error') {
      notice.className =
        'mt-4 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800';
    } else if (kind === 'success') {
      notice.className =
        'mt-4 rounded-2xl border border-mint/60 bg-mint/20 px-4 py-3 text-sm font-semibold text-ink';
    } else {
      notice.className =
        'mt-4 rounded-2xl border border-ink/15 bg-white/80 px-4 py-3 text-sm font-semibold text-ink/80';
    }

    notice.classList.remove('hidden');
    notice.textContent = text;
  }

  function showAuthFeedback(kind, message) {
    if (!els) return;

    const feedback = els['auth-feedback'];
    const text = typeof message === 'string' ? message.trim() : '';

    if (!text) {
      showElement(feedback, false, 'block');
      feedback.textContent = '';
      return;
    }

    feedback.className = kind === 'info'
      ? 'mt-4 rounded-xl border border-mint/50 bg-mint/20 px-4 py-3 text-sm font-semibold text-ink'
      : 'mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800';
    feedback.classList.remove('hidden');
    feedback.textContent = text;
  }

  function findField(mode, name) {
    const formConfig = els && els.forms ? els.forms[mode] : null;
    if (!formConfig) return null;
    return formConfig.fields.find((field) => field.name === name) || null;
  }

  function clearFieldError(field) {
    if (!field || !field.input || !field.errorElement) return;
    field.errorElement.textContent = '';
    field.input.removeAttribute('aria-invalid');
  }

  function setFieldError(field, message) {
    if (!field || !field.input || !field.errorElement) return;
    field.errorElement.textContent = message;
    field.input.setAttribute('aria-invalid', 'true');
  }

  function clearFormErrors(mode) {
    const formConfig = els && els.forms ? els.forms[mode] : null;
    if (!formConfig) return;
    formConfig.fields.forEach(clearFieldError);
  }

  function clearAllAuthErrors() {
    clearFormErrors('login');
    clearFormErrors('register');
  }

  function firstMessage(value) {
    if (Array.isArray(value)) {
      const found = value.find((item) => typeof item === 'string' && item.trim() !== '');
      return found ? found.trim() : '';
    }
    return typeof value === 'string' ? value.trim() : '';
  }

  function applyServerErrors(mode, error) {
    const formConfig = els.forms[mode];
    let firstInvalid = null;
    const unmapped = [];

    if (!error || !error.errors || typeof error.errors !== 'object') {
      return firstInvalid;
    }

    Object.keys(error.errors).forEach((key) => {
      const rootName = key.split('.')[0];
      const message = firstMessage(error.errors[key]);
      if (!message) return;

      const field = findField(mode, rootName);
      if (field) {
        setFieldError(field, message);
        if (!firstInvalid) firstInvalid = field;
      } else {
        unmapped.push(message);
      }
    });

    if (unmapped.length > 0) {
      showAuthFeedback('error', unmapped.join(' '));
    }

    return firstInvalid;
  }

  function validateLogin(values) {
    const errors = {};
    const email = values.email.trim();

    if (!email) {
      errors.email = 'Email wajib diisi.';
    } else if (!EMAIL_PATTERN.test(email)) {
      errors.email = 'Format email belum benar. Contoh: nama@email.com';
    } else if (email.length > 255) {
      errors.email = 'Email maksimal 255 karakter.';
    }

    if (!values.password) {
      errors.password = 'Password wajib diisi.';
    }

    return errors;
  }

  function validateRegister(values) {
    const errors = {};
    const name = values.name.trim();
    const email = values.email.trim();

    if (!name) {
      errors.name = 'Nama wajib diisi.';
    } else if (name.length > 255) {
      errors.name = 'Nama maksimal 255 karakter.';
    }

    if (!email) {
      errors.email = 'Email wajib diisi.';
    } else if (!EMAIL_PATTERN.test(email)) {
      errors.email = 'Format email belum benar. Contoh: nama@email.com';
    } else if (email.length > 255) {
      errors.email = 'Email maksimal 255 karakter.';
    }

    if (!values.password) {
      errors.password = 'Password wajib diisi.';
    } else if (values.password.length < 8) {
      errors.password = 'Password minimal 8 karakter.';
    } else if (values.password.length > 255) {
      errors.password = 'Password maksimal 255 karakter.';
    }

    if (!values.password_confirmation) {
      errors.password_confirmation = 'Konfirmasi password wajib diisi.';
    } else if (values.password_confirmation !== values.password) {
      errors.password_confirmation = 'Konfirmasi password tidak cocok.';
    }

    return errors;
  }

  function readFormValues(mode) {
    const values = {};
    els.forms[mode].fields.forEach((field) => {
      values[field.name] = field.input.value;
    });
    return values;
  }

  function validateForm(mode, values) {
    clearFormErrors(mode);
    const errors = mode === 'register' ? validateRegister(values) : validateLogin(values);
    let firstInvalid = null;

    els.forms[mode].fields.forEach((field) => {
      if (errors[field.name]) {
        setFieldError(field, errors[field.name]);
        if (!firstInvalid) firstInvalid = field;
      }
    });

    return firstInvalid;
  }

  function focusField(field) {
    if (field && field.input && typeof field.input.focus === 'function') {
      field.input.focus();
    }
  }

  function focusActiveField() {
    if (!els) return;
    const first = els.forms[authMode].fields[0];
    focusField(first);
  }

  function isAuthOpen() {
    return Boolean(els && !els['auth-dialog'].classList.contains('hidden'));
  }

  function setAuthMode(mode, shouldFocus) {
    authMode = mode === 'register' ? 'register' : 'login';

    els['auth-tab-login'].setAttribute('aria-selected', String(authMode === 'login'));
    els['auth-tab-register'].setAttribute('aria-selected', String(authMode === 'register'));

    els['auth-login-form'].classList.toggle('hidden', authMode !== 'login');
    els['auth-register-form'].classList.toggle('hidden', authMode !== 'register');

    els['auth-dialog-description'].textContent = authMode === 'register'
      ? 'Buat akun FlipPlay baru. Akun baru selalu terdaftar sebagai pengguna biasa.'
      : 'Masuk dengan akun FlipPlay untuk mengelola koleksi dan studio.';

    if (shouldFocus) focusActiveField();
  }

  function setAuthBusy(mode, busy) {
    const formConfig = els.forms[mode];
    if (!formConfig) return;

    Array.from(formConfig.form.elements).forEach((control) => {
      control.disabled = busy;
    });

    els['auth-tab-login'].disabled = busy;
    els['auth-tab-register'].disabled = busy;
    els['auth-close'].disabled = busy;
    els['auth-dialog'].setAttribute('aria-busy', busy ? 'true' : 'false');

    const submit = mode === 'register' ? els['auth-register-submit'] : els['auth-login-submit'];
    submit.textContent = busy
      ? 'Memproses…'
      : (mode === 'register' ? 'Daftar' : 'Masuk');
  }

  function isElementAvailable(element) {
    return Boolean(element && global.document.contains(element));
  }

  function openAuthDialog(mode, trigger) {
    if (!els || !session) return;
    if (authBusy) return;
    if (session.isAuthenticated()) return;
    if (isAuthOpen()) return;

    authTrigger = trigger || global.document.activeElement;
    authBusy = false;
    els['auth-login-form'].reset();
    els['auth-register-form'].reset();
    clearAllAuthErrors();
    showAuthFeedback('', '');
    setAuthBusy('login', false);
    setAuthBusy('register', false);
    setAuthMode(mode === 'register' ? 'register' : 'login', false);
    showElement(els['auth-dialog'], true, 'flex');
    focusActiveField();
  }

  function closeAuthDialog(restoreFocus) {
    if (!els || !isAuthOpen()) return;

    showElement(els['auth-dialog'], false, 'flex');
    els['auth-login-form'].reset();
    els['auth-register-form'].reset();
    clearAllAuthErrors();
    showAuthFeedback('', '');
    authBusy = false;
    setAuthBusy('login', false);
    setAuthBusy('register', false);
    setAuthMode('login', false);

    const trigger = authTrigger;
    authTrigger = null;

    if (restoreFocus && isElementAvailable(trigger) && typeof trigger.focus === 'function') {
      trigger.focus();
    }
  }

  function renderAccount(user) {
    if (!els) return;

    const authenticated = Boolean(user && typeof user === 'object' && user.name);
    const name = authenticated ? String(user.name) : '';
    const role = authenticated ? roleLabel(user.role) : '';

    showElement(els['account-desktop-guest'], !authenticated, 'flex');
    showElement(els['account-desktop-user'], authenticated, 'flex');
    showElement(els['account-mobile-guest'], !authenticated, 'flex');
    showElement(els['account-mobile-user'], authenticated, 'flex');

    els['account-desktop-name'].textContent = name;
    els['account-desktop-role'].textContent = role;
    els['account-mobile-name'].textContent = name;
    els['account-mobile-role'].textContent = role;
  }

  function setLogoutBusy(busy) {
    ['account-desktop-logout', 'account-mobile-logout'].forEach((id) => {
      const button = els[id];
      if (!button) return;
      button.disabled = busy;
      button.textContent = busy ? 'Keluar…' : 'Keluar';
    });
  }

  async function handleLogout() {
    if (!session || logoutBusy) return;

    logoutBusy = true;
    setLogoutBusy(true);

    try {
      await session.logout();
    } catch (error) {
      setNotice(
        'error',
        error && typeof error.message === 'string' && error.message.trim() !== ''
          ? error.message
          : 'Gagal keluar dari akun.'
      );
    } finally {
      logoutBusy = false;
      setLogoutBusy(false);
    }
  }

  async function handleAuthSubmit(mode, event) {
    event.preventDefault();
    if (!session || authBusy) return;

    const values = readFormValues(mode);
    const firstInvalid = validateForm(mode, values);
    showAuthFeedback('', '');

    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }

    authBusy = true;
    setAuthBusy(mode, true);
    let pendingFocusField = null;

    try {
      if (mode === 'register') {
        await session.register({
          name: values.name.trim(),
          email: values.email.trim(),
          password: values.password,
          password_confirmation: values.password_confirmation
        });
      } else {
        await session.login({
          email: values.email.trim(),
          password: values.password
        });
      }

      authBusy = false;
      setAuthBusy(mode, false);
      closeAuthDialog(false);
      const snapshot = session.getSnapshot();
      if (snapshot.authenticated && snapshot.user) {
        const target = global.matchMedia && global.matchMedia('(min-width: 768px)').matches
          ? els['account-desktop-logout']
          : els['account-mobile-logout'];
        if (isElementAvailable(target) && typeof target.focus === 'function') {
          target.focus();
        }
      }
    } catch (error) {
      const invalidField = error && error.status === 422
        ? applyServerErrors(mode, error)
        : null;
      const message = error && typeof error.message === 'string' && error.message.trim() !== ''
        ? error.message.trim()
        : 'Permintaan autentikasi gagal. Silakan coba lagi.';
      showAuthFeedback('error', message);

      if (invalidField) {
        pendingFocusField = invalidField;
      } else if (error && error.status === 401 && mode === 'login') {
        pendingFocusField = findField('login', 'password');
      }
    } finally {
      if (authBusy) {
        authBusy = false;
        setAuthBusy(mode, false);
      }
      // Fokus dipindahkan setelah kontrol diaktifkan kembali (field tidak disabled).
      if (pendingFocusField) focusField(pendingFocusField);
    }
  }

  function handleSessionChanged(event) {
    const detail = event && event.detail && typeof event.detail === 'object'
      ? event.detail
      : {};
    const authenticated = Boolean(detail.authenticated && detail.user);

    renderAccount(authenticated ? detail.user : null);

    if (detail.reason === 'expired') {
      setNotice('error', detail.message || 'Sesi login berakhir. Silakan login kembali.');
    } else if (detail.reason === 'logout') {
      setNotice('info', detail.message || 'Anda telah keluar.');
    } else if (detail.reason === 'login' && authenticated) {
      setNotice('success', `Berhasil masuk sebagai ${detail.user.name}.`);
    } else if (detail.reason === 'register' && authenticated) {
      setNotice('success', `Registrasi berhasil. Anda masuk sebagai ${detail.user.name}.`);
    }
  }

  function trapFocus(event) {
    if (!isAuthOpen()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!authBusy) closeAuthDialog(true);
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = Array.from(
      els['auth-dialog'].querySelectorAll('button, input')
    ).filter((element) =>
      !element.disabled &&
      !element.closest('.hidden') &&
      element.getAttribute('tabindex') !== '-1'
    );

    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = global.document.activeElement;

    if (event.shiftKey && (active === first || !els['auth-dialog'].contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !els['auth-dialog'].contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  function bindEvents() {
    els['auth-close'].addEventListener('click', () => {
      if (!authBusy) closeAuthDialog(true);
    });

    els['auth-dialog'].addEventListener('click', (event) => {
      if (event.target === els['auth-dialog'] && !authBusy) {
        closeAuthDialog(true);
      }
    });

    els['auth-tab-login'].addEventListener('click', () => {
      if (authBusy || authMode === 'login') return;
      showAuthFeedback('', '');
      setAuthMode('login', true);
    });

    els['auth-tab-register'].addEventListener('click', () => {
      if (authBusy || authMode === 'register') return;
      showAuthFeedback('', '');
      setAuthMode('register', true);
    });

    ['login', 'register'].forEach((mode) => {
      const formConfig = els.forms[mode];
      formConfig.form.addEventListener('submit', (event) => {
        handleAuthSubmit(mode, event);
      });

      formConfig.fields.forEach((field) => {
        field.input.addEventListener('input', () => {
          if (field.input.getAttribute('aria-invalid') === 'true') {
            clearFieldError(field);
          }
          if (!els['auth-feedback'].classList.contains('hidden')) {
            showAuthFeedback('', '');
          }
        });
      });
    });

    els['account-desktop-logout'].addEventListener('click', handleLogout);
    els['account-mobile-logout'].addEventListener('click', handleLogout);

    global.document.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;

      const trigger = target.closest('[data-auth-open]');
      if (!trigger) return;

      event.preventDefault();
      openAuthDialog(trigger.getAttribute('data-auth-open'), trigger);
    });

    global.addEventListener('flipplay:open-auth-dialog', (event) => {
      const detail = event && event.detail && typeof event.detail === 'object'
        ? event.detail
        : {};
      openAuthDialog(detail.mode === 'register' ? 'register' : 'login', detail.trigger || null);
    });

    global.document.addEventListener('keydown', trapFocus);
    global.addEventListener('flipplay:session-changed', handleSessionChanged);
  }

  function init() {
    if (!global.FlipPlaySession) {
      console.warn('[FlipPlay] Modul sesi tidak tersedia; UI akun tidak dijalankan.');
      return;
    }

    session = global.FlipPlaySession;
    els = collectElements();
    if (!els) return;

    bindEvents();

    const snapshot = session.getSnapshot();
    renderAccount(snapshot.authenticated ? snapshot.user : null);
    setNotice('', '');
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  global.FlipPlayAccount = Object.freeze({
    open: (mode, trigger) => openAuthDialog(mode, trigger),
    close: () => closeAuthDialog(true)
  });
})(typeof window !== 'undefined' ? window : globalThis);

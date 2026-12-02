const VALID_DASHBOARD_TABS = new Set([
  'workspace',
  'rag',
  'documents',
  'analytics',
  'insights',
  'statement'
]);

function normalizeRole(rawRole) {
  if (rawRole) {
    return String(rawRole).trim().toLowerCase() === 'admin' ? 'admin' : 'merchant';
  }
  try {
    const directRole = localStorage.getItem('idp_role');
    if (directRole) {
      return String(directRole).trim().toLowerCase() === 'admin' ? 'admin' : 'merchant';
    }
    const rawUser = localStorage.getItem('idp_user');
    if (rawUser && rawUser.startsWith('{')) {
      const parsed = JSON.parse(rawUser);
      const userRole = parsed?.role || parsed?.user?.role;
      if (userRole) {
        return String(userRole).trim().toLowerCase() === 'admin' ? 'admin' : 'merchant';
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return 'merchant';
}

function isSafeInternalPath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//');
}

export function redirectAfterAuth(navigate, location, roleOverride) {
  const role = normalizeRole(roleOverride);
  const params = new URLSearchParams(location?.search || '');

  const queryNext = params.get('next');
  const queryTab = params.get('tab');
  const queryOpenRag = params.get('openRag') === '1';

  const stateRedirectTo = location?.state?.redirectTo;
  const stateRedirectState = location?.state?.redirectState || {};

  let targetPath = isSafeInternalPath(stateRedirectTo)
    ? stateRedirectTo
    : isSafeInternalPath(queryNext)
    ? queryNext
    : null;

  const candidateTab = stateRedirectState?.tab || queryTab;
  const validTab =
    candidateTab && VALID_DASHBOARD_TABS.has(candidateTab) ? candidateTab : null;

  if (!targetPath) {
    targetPath = role === 'admin' ? '/dashboard' : '/workspace';
  }

  const nextState = {
    ...stateRedirectState,
    ...(role === 'admin' && targetPath === '/dashboard'
      ? { tab: validTab || 'documents' }
      : validTab
      ? { tab: validTab }
      : {}),
    ...(queryOpenRag ? { openRag: true } : {})
  };

  navigate(targetPath, {
    state: Object.keys(nextState).length > 0 ? nextState : undefined,
    replace: true
  });
}

export default redirectAfterAuth;
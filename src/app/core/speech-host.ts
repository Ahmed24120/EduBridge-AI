// Development only. The production build replaces the entire module.
export const speechHost = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? 'http://127.0.0.1:8765' : '';

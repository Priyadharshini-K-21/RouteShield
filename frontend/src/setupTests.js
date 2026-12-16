import '@testing-library/jest-dom';

// Polyfill ResizeObserver for Recharts ResponsiveContainer inside jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

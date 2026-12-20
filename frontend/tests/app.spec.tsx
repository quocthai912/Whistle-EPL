import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { App } from '../src/app/App';

test('visitors see the Vietnamese public lookup shell without internal administration controls', () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );

  const home = screen.getByRole('link', { name: 'Whistle-EPL' });
  const login = screen.getByRole('link', { name: 'Đăng nhập' });
  expect(home).toBeVisible();
  expect(home).toHaveAttribute('href', '/');
  expect(login).toBeVisible();
  expect(login).toHaveAttribute('href', '/login');
  expect(screen.queryByText('Nền tảng quản trị giải đấu')).toBeNull();

  const adminControl = { name: /tài khoản|phân quyền|nhật ký/i };
  expect(screen.queryByRole('button', adminControl)).toBeNull();
  expect(screen.queryByRole('link', adminControl)).toBeNull();
});

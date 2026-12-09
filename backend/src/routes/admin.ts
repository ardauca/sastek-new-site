import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env } from '../lib/types';
import { loginPage } from '../admin/login';
import { dashboardPage } from '../admin/dashboard';

export const adminApp = new Hono<{ Bindings: Env }>();

function sendSecureAdminHtml(c: Context<{ Bindings: Env }>, html: string) {
  c.header('X-Frame-Options', 'DENY');
  c.header('Content-Security-Policy', "frame-ancestors 'none'");
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  return c.html(html);
}

adminApp.get('/', (c) => c.redirect('/admin/'));
adminApp.get('/admin', (c) => c.redirect('/admin/'));
adminApp.get('/admin/', (c) => sendSecureAdminHtml(c, loginPage));
adminApp.get('/admin/dashboard', (c) => sendSecureAdminHtml(c, dashboardPage));

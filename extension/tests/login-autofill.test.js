import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../panel.html',import.meta.url),'utf8');
const panel=readFileSync(new URL('../panel.js',import.meta.url),'utf8');

test('login form uses standard names and autocomplete hints for browser password managers',()=>{
 assert.match(html,/<input id="username" name="username"[^>]*autocomplete="username"/);
 assert.match(html,/<input id="password" name="password" type="password" autocomplete="current-password"/);
 assert.match(html,/<select id="region" name="region">/);
});

test('Product IQ remembers only region and username, never the password',()=>{
 const sets=[...panel.matchAll(/chrome\.storage\.local\.set\(\{([^}]*)\}/g)].map(m=>m[1]);
 assert.ok(sets.some(s=>s.includes('loginPrefs')),'loginPrefs is saved');
 for(const s of sets)assert.ok(!/password/i.test(s),'storage write must not include a password: '+s);
 const save=panel.slice(panel.indexOf('async function saveLoginPrefs'),panel.indexOf('async function restoreLoginPrefs'));
 assert.ok(save.length>0&&!/password/i.test(save),'saveLoginPrefs must not touch the password');
});

test('password is never stored or handed to a credential API; only region and username are remembered after success',()=>{
 assert.match(panel,/if\(r\?\.code===200\|\|r\?\.code===212\)saveLoginPrefs\(platform,username\);/);
 assert.ok(!panel.includes('PasswordCredential'));
});

test('website sign-in button is labelled for both password and SSO users',()=>{
 assert.match(html,/<button id="ssoSignIn"[^>]*>Sign in with Pacvue website<\/button>/);
 assert.match(html,/id="ssoHint"[^>]*>Use your Pacvue web login, including company SSO/);
});

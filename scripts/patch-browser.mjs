// patch-browser.mjs — (2026-12-26) 구글·카카오 로그인 창이 안 보이는 문제 수정 (iOS)
//   Capacitor 7 의 bridge.presentVC 는 fullscreen 일 때 임시 창(tmpWindow)을 새로 만드는데,
//   SceneDelegate(UIScene)를 쓰는 앱에서는 그 창이 화면(windowScene)에 연결되지 않아 보이지 않음
//   → @capacitor/browser 가 앱의 실제 화면 위에 바로 띄우게 바꿈
// 순서: npm ci → 이 스크립트 → npx cap sync ios   (여러 번 돌려도 됨)
// Capacitor 8.5 이상으로 올리면 이 스크립트와 codemagic.yaml 의 해당 단계를 지우기
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'node_modules/@capacitor/browser/ios/Sources/BrowserPlugin/BrowserPlugin.swift');
const OLD = 'self?.bridge?.presentVC(viewController, animated: true, completion: {';
const NEW = 'self?.bridge?.viewController?.present(viewController, animated: true, completion: {';
const fail = (m) => { console.error('[patch-browser] ❌ ' + m); process.exit(1); };

if (!fs.existsSync(FILE)) fail('파일 없음(npm ci 를 먼저 실행): ' + FILE);
const s = fs.readFileSync(FILE, 'utf8');
if (s.includes(NEW)) {
  console.log('[patch-browser] 이미 수정돼 있음');
} else {
  // 플러그인이 바뀌어 고칠 곳을 못 찾으면, 로그인이 안 되는 앱이 나가지 않게 빌드를 멈춤
  if (s.split(OLD).length !== 2) fail('고칠 줄을 찾지 못함 — @capacitor/browser 버전이 바뀌었는지 확인');
  fs.writeFileSync(FILE, s.replace(OLD, NEW));
  console.log('[patch-browser] ✅ 수정함');
}

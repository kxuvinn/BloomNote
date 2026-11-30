import { router } from 'expo-router';

/**
 * 로그인 · 회원가입이 끝나고 홈으로: 시작 · 로그인 화면을 쌓인 화면에서 모두 없앤다
 * → 홈에서 쓸어 넘기거나 뒤로 가기를 눌러도 로그인 화면으로 돌아가지 않는다
 */
export function enterHome() {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/home');
}

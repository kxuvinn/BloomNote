import { Redirect } from 'expo-router';

// 앱을 켜면 항상 "시작하기" 화면부터 (로그인은 페이크라 저장해 둔 로그인 상태가 없음)
export default function Index() {
  return <Redirect href="/welcome" />;
}

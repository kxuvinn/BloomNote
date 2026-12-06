import { ArchiveAddButton, ArchiveList } from '@/components/archive-list';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';

/**
 * 나의 꽃 아카이브 (마이페이지 '나의 꽃 아카이브' · 홈 '전체보기'로 들어올 때)
 * 아래 메뉴의 아카이브 탭과 목록은 같고, 위에 뒤로가기가 있어서 들어온 화면으로 돌아간다.
 * (탭으로 옮기면 화면이 쌓이지 않아 뒤로가기가 홈으로 가기 때문에 따로 둔다)
 */
export default function MyArchive() {
  return (
    <Screen>
      <NavBar title="나의 꽃 아카이브" right={<ArchiveAddButton />} />
      <ArchiveList />
    </Screen>
  );
}

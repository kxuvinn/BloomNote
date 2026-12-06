import { ArchiveAddButton, ArchiveList } from '@/components/archive-list';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';

/**
 * 피그마 C-02 나의 꽃 아카이브 (아래 메뉴의 아카이브 탭)
 * 마이페이지 · 홈 '전체보기'로 들어오면 뒤로가기가 있는 app/my-archive.tsx가 열린다 (목록은 같음)
 */
export default function Archive() {
  return (
    <Screen bottomInset={false}>
      <PageTitle title="나의 꽃 아카이브" right={<ArchiveAddButton />} />
      <ArchiveList />
    </Screen>
  );
}

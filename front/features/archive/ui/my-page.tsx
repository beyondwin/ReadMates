import { MyReadingShelf, type MyReadingShelfProps } from "./my-page/my-reading-shelf";

export default function MyPage(props: MyReadingShelfProps) {
  return <MyReadingShelf {...props} />;
}

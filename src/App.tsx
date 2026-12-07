import { FileLab } from "./features/dev/FileLab";
import { TokenPreview } from "./ui/TokenPreview";

export default function App() {
  return (
    <>
      <div className="bg-bg p-8 pb-0">
        <FileLab />
      </div>
      <TokenPreview />
    </>
  );
}
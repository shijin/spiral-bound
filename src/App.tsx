import { ScriptEditor } from "./editor/ScriptEditor";
import { makeSampleContents } from "./core/testing/sampleProject";
import { FileLab } from "./features/dev/FileLab";
import { TokenPreview } from "./ui/TokenPreview";
const sample = makeSampleContents();
export default function App() {
  return (
    <>
      <div className="bg-bg p-8 pb-0">
        <ScriptEditor initialElements={sample.screenplay.elements} />
        <FileLab />
      </div>
      <TokenPreview />
    </>
  );
}
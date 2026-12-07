import { PRODUCT_NAME } from "./config/product";
import { ScriptEditor } from "./editor/ScriptEditor";
import { FileLab } from "./features/dev/FileLab";
import { KeystrokeMeter } from "./features/dev/KeystrokeMeter";
import { makeDemoElements } from "./features/dev/demoScript";
import { makeLongScript } from "./features/dev/longScript";
import { TokenPreview } from "./ui/TokenPreview";

// Temporary. Add ?long to the address to load the feature-length speed test
// script with the speed readout. The real app screens replace this later.
const isSpeedTest = new URLSearchParams(window.location.search).has("long");
const elements = isSpeedTest ? makeLongScript() : makeDemoElements();

export default function App() {
  return (
    <main>
      <h1 className="p-4 text-h2">{PRODUCT_NAME}</h1>
      <ScriptEditor initialElements={elements} />
      {isSpeedTest ? <KeystrokeMeter elementCount={elements.length} /> : null}
      {isSpeedTest ? null : <FileLab />}
      {isSpeedTest ? null : <TokenPreview />}
    </main>
  );
}

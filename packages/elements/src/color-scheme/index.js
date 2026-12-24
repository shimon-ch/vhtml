/**
 * 配色の選択を保存し、次に開いたページで復元する（ADR-0014 の「JS が足す強化」）。
 * 選択を配色に映すのは index.css の役目で、この JS がなくても切り替えられる。
 */

/** 保存に使う鍵。ラジオの `name` と同じにする。 */
const KEY = "vhtml-color-scheme";

/** 保存先。埋め込みや私用閲覧で遮断されていると、参照しただけで例外になる。そのときは保存も復元もしない。 */
function storage() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

// 保存がないときも、合うラジオのない値のときも、テンプレートの既定（system）のまま残す
const saved = storage()?.getItem(KEY);
for (const radio of document.getElementsByName(KEY)) {
  if (radio instanceof HTMLInputElement && radio.value === saved) radio.checked = true;
}

document.addEventListener("change", ({ target }) => {
  if (target instanceof HTMLInputElement && target.name === KEY) {
    storage()?.setItem(KEY, target.value);
  }
});

// 拡張機能の content script 用: ベスト枠平均を「旧基準(ベスト30)」「現行(ベスト50)」の2つのボタンで確認する
// リーセント枠は計算しない / 定数が見つからない曲を表示する

// ---------- 式 ----------
const TRACK_COMPLETE_BONUS = 0.2;

// 譜面別ポテンシャルの基本部分(TRACK COMPLETE の加算なし)
function pttBase(constant, score) {
  if (score >= 10_000_000) return constant + 2.0;
  if (score >= 9_800_000) return constant + 1.0 + (score - 9_800_000) / 200_000;
  return Math.max(0, constant + (score - 9_500_000) / 300_000);
}

// 旧基準: 基本部分だけ(ベスト30)
const pttOld = (constant, score) => pttBase(constant, score);

// 現行: 基本部分 + TRACK COMPLETE の +0.2(ベスト枠の曲は全部クリア済みとみなす)(ベスト50)
const pttLatest = (constant, score) => pttBase(constant, score) + TRACK_COMPLETE_BONUS;

// ---------- 共通の部品 ----------
// 曲名の表記ゆれ(全角半角・大文字小文字・空白)を吸収して比較する
const norm = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
// Arcaea の表示に合わせて小数第3位以下を切り捨てる
const floor2 = (x) => Math.floor(x * 100) / 100;

// musicList.json は1回だけ読み込む
let tablePromise = null;
function loadTable() {
  if (!tablePromise) {
    tablePromise = fetch(chrome.runtime.getURL("musicList.json"))
      .then((r) => r.json())
      .then((data) => new Map(Object.entries(data).map(([k, v]) => [norm(k), v])));
  }
  return tablePromise;
}

// ページ上のベスト枠(count 曲)の曲名・難易度・スコアを読み取る
// card は1曲につき2要素ずつ並んでいて、曲の情報は奇数番目(1, 3, 5, ...)にある
function readBestCards(count) {
  const cards = document.getElementsByClassName("card");
  const rows = [];
  for (let n = 1; n <= count; n++) {
    const card = cards[2 * n - 1];
    if (!card) break; // ページに載っている曲数が count より少ない
    const name = card.getElementsByClassName("no-overflow")[0].textContent.trim();
    const score = parseInt(
      card.getElementsByClassName("experince")[0].textContent.replace(/[^0-9]/g, ""),
      10
    );
    const diff = card.getElementsByClassName("label small-label")[0].textContent.trim();
    rows.push({ no: n, key: `${name}[${diff}]`, score });
  }
  return rows;
}

// 指定した式・曲数でベスト枠平均を計算して表示する
async function checkBest(label, pttFn, count) {
  try {
    const table = await loadTable();
    const rows = readBestCards(count).map((r) => {
      const constant = table.get(norm(r.key));
      return { ...r, constant, ptt: constant === undefined ? null : pttFn(constant, r.score) };
    });

    // 1曲ずつの値(ゲーム内の表示と比べて、ずれている曲を探せる)
    console.table(rows);

    const matched = rows.filter((r) => r.ptt !== null);
    const missing = rows.filter((r) => r.ptt === null);
    const total = matched.reduce((sum, r) => sum + r.ptt, 0);

    let msg = `ベスト${count}平均(${label}): ${floor2(total / count).toFixed(2)}`;
    if (rows.length < count) {
      msg += `\n\n⚠ ページ上で読み取れた曲が ${rows.length} 件でした(${count} 件に満たないぶんは0として計算)`;
    }
    if (missing.length) {
      msg +=
        `\n\n定数が見つからない曲が ${missing.length} 件あります(0として計算)\n` +
        missing.map((r) => `・${r.key}`).join("\n");
    }
    alert(msg);
  } catch (error) {
    console.error("Error loading JSON:", error);
  }
}

// ボタンを作って画面の先頭に追加する
function addButton(text, onClick) {
  const button = document.createElement("button");
  button.textContent = text;
  button.className = "button";
  button.addEventListener("click", onClick);

  button.style.width = "100%";
  button.style.height = "auto";
  button.style.background = "linear-gradient(to right, #B0FFFF, pink)";
  button.style.fontFamily =
    "Open Sans,Yu Gothic Medium,Yu Gothic,Noto Sans JP,sans-serif";
  document.body.prepend(button);
}

// ---------- ボタン ----------
// 後から追加したものが上に並ぶので、現行が上・旧基準が下になる
addButton("ベスト枠を確認!(旧基準・ベスト30)", () => checkBest("旧基準", pttOld, 30));
addButton("ベスト枠を確認!(現行・ベスト50)", () => checkBest("現行", pttLatest, 50));
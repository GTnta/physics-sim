"use strict";

const math = {
  row: (...parts) => '<mrow>' + parts.join("") + '</mrow>',
  symbol: (value) => '<mi>' + value + '</mi>',
  op: (value) => '<mo>' + value + '</mo>',
  number: (value) => '<mn>' + value + '</mn>',
  sub: (base, index) => '<msub>' + base + index + '</msub>',
  sup: (base, power) => '<msup>' + base + power + '</msup>',
  frac: (numerator, denominator) => '<mfrac>' + numerator + denominator + '</mfrac>',
  lines: (...equations) => '<mtable columnalign="left">' +
    equations.map((equation) => '<mtr><mtd>' + equation + '</mtd></mtr>').join("") + '</mtable>',
  mean: (value) => {
    const width = value.startsWith("<msup><msub>") ? " wide"
      : value.startsWith("<mi>") ? " short" : "";
    return '<mover accent="true">' + value +
      '<mtext><span aria-hidden="true" class="mean-rule' + width + '"></span></mtext></mover>';
  },
  inline: (value) => '<math>' + value + '</math>'
};
const { row, symbol: mi, op, number: mn, sub, sup, frac, mean, inline } = math;
const equal = op("=");
const plus = op("+");
const minus = op("−");
const vx = sub(mi("v"), mi("x"));
const vy = sub(mi("v"), mi("y"));
const vz = sub(mi("v"), mi("z"));
const square = (base) => sup(base, mn(2));
const dt = row(mi("Δ"), mi("t"));
const deltaP = row(mi("Δ"), mi("p"));
const impulseOf = (name) => sub(mi("I"), '<mtext>' + name + '</mtext>');
const moleculeImpulse = impulseOf("分子");
const wallImpulse = impulseOf("壁");
const mv = row(mi("m"), vx);
const twiceMv = row(mn(2), mv);
const averageF = mean(mi("f"));
const meanX = mean(square(vx));
const meanY = mean(square(vy));
const meanZ = mean(square(vz));
const meanV = mean(square(mi("v")));
const energy = frac(row(mi("m"), meanV), mn(2));
const meanEnergy = mean(sub(mi("E"), mi("k")));
const boltzmann = sub(mi("k"), mi("B"));
const avogadro = sub(mi("N"), mi("A"));
const boltzmannEnergy = row(frac(mn(3), mn(2)), boltzmann, mi("T"));
const pressureVolume = frac(row(mi("N"), mi("m"), meanV), mn(3));
const idealGasEnergy = row(mi("n"), mi("R"), mi("T"));
const energyTemperatures = { low: 300, high: 1200 };
const energyTemperatureRatio = energyTemperatures.high / energyTemperatures.low;
const energySpeedRatio = Math.sqrt(energyTemperatureRatio);
const vectorV = '<mover accent="true"><mi>v</mi><mo>→</mo></mover>';

const lessonScenes = [
  { id: "box", title: "立方体の中の気体分子", duration: 7, intro:
    "分子の運動から、まず壁にかかる圧力を求めます。その圧力の式を使うと、気体の内部エネルギーが温度とどう関係するかが分かります。",
  steps: [["一辺 " + inline(mi("L")) + " の容器に、質量 " + inline(mi("m")) + " の同じ分子が " + inline(mi("N")) + " 個入っています。分子間の衝突を省き、壁とは弾性衝突するモデルを考えます。", row(mi("V"), equal, sup(mi("L"), mn(3)))]] },
  { id: "vector", title: "分子1個の速度を3成分に分ける", duration: 7, intro:
    "ある分子に着目して考えます。青で示した分子の速度を" + inline(vectorV) + "とします。",
  steps: [
    ["3方向の速度成分を合わせると、分子が実際に進む向きと速さを表す速度ベクトルになります。", row(vectorV, equal, sub(vectorV, mi("x")), plus, sub(vectorV, mi("y")), plus, sub(vectorV, mi("z")))],
    ["反射すると、その壁に垂直な成分だけが反転します。壁に平行な成分はそのままです。", null]
  ] },
  { id: "plane", title: "箱を正面から見て、xy 平面で考える", duration: 7, intro:
    "簡単のために正面から見た図を考えます。",
  steps: [] },
  { id: "axis", title: "x 軸方向の運動だけを取り出す", duration: 8, intro:
    "さらに簡単にするために" + inline(mi("x")) + "軸成分だけを考えます。弾性衝突するため、" +
    inline(mi("x")) + "成分の大きさは衝突前後で変わりません。上下や奥行きの壁に当たっても、横の運動はそのままです。",
  steps: [["", row(op("|"), vx, op("|"), equal, '<mtext>一定</mtext>')]] },
  { id: "wall", title: "右の壁 S に注目する", duration: 4.2, intro:
    "ここでは" + inline(mi("x")) + "軸に垂直な壁" + inline(mi("S")) + "が受ける力だけを考えていきます。この壁に衝突した分子は速度の" +
    inline(mi("x")) + "成分だけが変化するため、分子が受ける力積は" + inline(mi("x")) + "軸方向の運動量の変化から求めることができます。",
  steps: [] },
  { id: "impulse", number: "6a", title: "1回の衝突で分子が受ける力積", duration: 7, intro:
    "運動量の変化量と物体が受けた力積は等しいため、分子が受ける力積を求めるには、衝突前後の運動量を比べます。右向きを正とし、衝突直前の " + inline(vx) + " を正の値とします。",
  steps: [
    ["右の壁と弾性衝突するので、横方向の運動量は大きさを保ったまま符号が反転します。衝突後の運動量から衝突前の運動量を引くと、左向きの変化が得られます。", row(deltaP, equal, op("("), minus, mv, op(")"), minus, mv, equal, minus, twiceMv)],
    ["壁から分子が受ける力積は、衝突による分子の運動量の変化に等しくなります。", row(moleculeImpulse, equal, deltaP, equal, minus, twiceMv)]
  ] },
  { id: "reaction", number: "6b", title: "作用・反作用から壁が受ける力積へ", duration: 8, intro:
    "分子と壁が接触している間、壁は分子を左へ押し、分子は壁を右へ押します。この二つの力が作用・反作用です。",
  steps: [
    ["二つの力は大きさが等しく、向きが逆なので、同じ衝突時間に受けた力積も、同じ大きさで逆向きになります。", row(wallImpulse, equal, minus, moleculeImpulse, equal, twiceMv)]
  ] },
  { id: "return", number: "7", title: "次に同じ壁へ戻るまで", duration: 8, intro:
    "力積は力×時間で計算できます。壁が受ける力は単位時間あたりの力積です。衝突にかかる時間は壁に衝突してから次に壁に衝突するまでの時間を考えれば良いです。",
  steps: [
    ["右の壁に衝突してから、再び同じ壁に衝突するまでの時間を考えます。横の速さは一定なので、反対の壁までの距離をその速さで割れば片道の時間が分かります。", row(sub(mi("t"), "<mtext>片道</mtext>"), equal, frac(mi("L"), row(op("|"), vx, op("|"))))],
    ["反対の壁で折り返し、横の速さを保ったまま同じ距離を戻ります。往復距離は一辺の2倍です。", row(dt, equal, frac(row(mn(2), mi("L")), row(op("|"), vx, op("|"))))]
  ] },
  { id: "force", number: "8", title: "1個の分子が壁を押す平均の力", duration: 9, intro:
    "直前の場面で分子が右の壁に戻ったところから、さらに衝突を追います。左の正面図では縦横を同じ縮尺で描いているので、反射しても速さが一定なのを見て取れます。右の壁で衝突すると、グラフの現在位置が山の頂点を通ります。山一つの面積は衝突1回分の力積です。",
  steps: [
    ["衝突と衝突の間に平均の力がずっと働いたと考えても、壁が受ける力積は同じです。力積を衝突の間隔で割ると、平均の力が求まります。", row(averageF, dt, equal, wallImpulse)],
    ["力積と衝突間隔を代入します。衝突直前の横の速度成分は正なので、絶対値を外して整理できます。", row(averageF, equal, frac(wallImpulse, dt), equal, frac(twiceMv, frac(row(mn(2), mi("L")), vx)), equal, frac(row(mi("m"), square(vx)), mi("L")))]
  ] },
  { id: "sum", number: "9", title: "N 個の分子が壁を押す力", duration: 10,
  steps: [
    ["観察中の平均の力は、その間に壁が受けたすべての力積を観察時間で割った値です。気体全体の平均の力は、分子1個ごとの平均の力をすべて足して表せます。", row(mi("F"), equal, frac(mi("m"), mi("L")), op("("), square(sub(mi("v"), row(mi("x"), op(","), mn(1)))), plus, op("⋯"), plus, square(sub(mi("v"), row(mi("x"), op(","), mi("N")))), op(")"))],
    ["それぞれの分子の横方向の速度成分を二乗して平均したものを " + inline(meanX) + " とすると、" + inline(mi("F")) + " は次の式で表されます。", row(mi("F"), equal, frac(row(mi("N"), mi("m"), meanX), mi("L")))]
  ] },
  { id: "pressure", number: "10", title: "壁が受ける圧力", duration: 0, intro:
    "前の場面で求めた、右の壁にかかる平均の力 " + inline(mi("F")) + " を使います。圧力は単位面積あたりの力なので、この力を壁の面積 " + inline(mi("S")) + " で割ります。",
  steps: [
    ["一辺の3乗が容器の体積です。", row(mi("P"), equal, frac(mi("F"), mi("S")), equal, frac(row(mi("N"), mi("m"), meanX), sup(mi("L"), mn(3))), equal, frac(row(mi("N"), mi("m"), meanX), mi("V")))],
    ["各分子について、3方向の速度成分の二乗を足すと速さの二乗になるので、全分子について平均してもこの関係は成り立ちます。熱運動は等方的なので、3方向の成分の二乗平均は等しくなります。", math.lines(
      row(meanX, plus, meanY, plus, meanZ, equal, meanV),
      row(meanX, equal, meanY, equal, meanZ, equal, frac(meanV, mn(3)))
    )],
    ["これを圧力の式に代入すると、分子の速さと圧力を結ぶ式が得られます。", row(mi("P"), equal, frac(row(mi("N"), mi("m"), meanV), row(mn(3), mi("V"))))]
  ] },
  { id: "energy", number: "11", title: "内部エネルギーと絶対温度", duration: 15, intro:
    "単原子分子理想気体では、速度の大きさから分子1個ずつの運動エネルギーが決まり、全分子の分を足すと内部エネルギーになります。図の平均は注目した3個の例です。式では全分子の平均を使います。",
  steps: [
    ["圧力の式の両辺に体積 " + inline(mi("V")) + " を掛けます。", row(mi("P"), mi("V"), equal, pressureVolume)],
    ["ここで、状態方程式 " + inline(row(mi("P"), mi("V"), equal, idealGasEnergy)) + " より、次の式が得られます。", row(pressureVolume, equal, idealGasEnergy)],
    ["式を変形して分子1個あたりの平均運動エネルギー " + inline(row(meanEnergy, equal, energy)) + " を求めると、平均運動エネルギーは絶対温度 " + inline(mi("T")) + " に比例することが分かります。",
      row(meanEnergy, equal, energy, equal, frac(mn(3), mn(2)), frac(idealGasEnergy, mi("N")))],
    ["内部エネルギーは分子の運動エネルギーの総和です。", row(mi("U"), equal, mi("N"), op("×"), meanEnergy, equal, frac(mn(3), mn(2)), idealGasEnergy)],
    ["補足。アボガドロ数 " + inline(avogadro) + " を用いると " + inline(row(mi("N"), equal, mi("n"), avogadro)) + " です。"
      + inline(row(mi("R"), op("/"), avogadro)) + " をボルツマン定数 " + inline(boltzmann) + " で表すと、物質量を使わずに分子1個あたりの平均運動エネルギーと温度を結びつけられます。",
      row(meanEnergy, equal, frac(mn(3), mn(2)), frac(mi("R"), avogadro), mi("T"), equal, boltzmannEnergy), "note"],
    [`同じ量の気体を ${energyTemperatures.low} K と ${energyTemperatures.high} K で比べると、絶対温度・平均運動エネルギー・内部エネルギーは ${energyTemperatureRatio} 倍です。図では各分子の速さを ${energySpeedRatio} 倍にしているので、平均の速さも ${energySpeedRatio} 倍です。`, null]
  ] }
];

const lessonSupplements = [
  { id: "mean", number: "補足1", title: "なぜ速度成分を二乗してから平均するのか", duration: 9, intro:
    "箱の分子を見ながら、横の速度成分だけを数えます。右向きと左向きの分子が同じ速さで対になる例です。グラフの橙色の点は平均値です。",
  steps: [
    ["符号つきの成分は、左右で相殺します。その平均の二乗もゼロです。", row(mean(vx), equal, mn(0), op(","), square(row(op("("), mean(vx), op(")"))), equal, mn(0))],
    ["個々の成分を二乗してから足すと、左右とも正に寄与します。右の壁を押す平均の力を求めるときに使うのはこちらです。", row(meanX, op(">"), mn(0))]
  ] },
  { id: "direction", number: "補足2", title: "熱運動と気体全体の流れ", duration: 9, intro:
    "左は等方的な熱運動、右は同じ熱運動に右向きの流れが重なった場合です。二つの観察範囲を、同じ時刻・同じ縮尺で比べます。",
  steps: [
    ["等方的な熱運動では、どの方向にも偏りがないので、3成分の二乗平均は同じです。", row(meanX, equal, mean(square(vy)), equal, mean(square(vz)), equal, frac(meanV, mn(3)))],
    ["この例では右向きの流れがあるため、横の速度成分の平均は正です。気体と一緒に移動する視点では、全体の流れを差し引いた熱運動が残ります。", row(mean(vx), op(">"), mn(0))]
  ] }
];

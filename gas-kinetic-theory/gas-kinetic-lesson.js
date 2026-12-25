"use strict";

const math = {
  row: (...parts) => '<mrow>' + parts.join("") + '</mrow>',
  symbol: (value) => '<mi>' + value + '</mi>',
  op: (value) => '<mo>' + value + '</mo>',
  number: (value) => '<mn>' + value + '</mn>',
  sub: (base, index) => '<msub>' + base + index + '</msub>',
  sup: (base, power) => '<msup>' + base + power + '</msup>',
  frac: (numerator, denominator) => '<mfrac>' + numerator + denominator + '</mfrac>',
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
const meanV = mean(square(mi("v")));
const energy = frac(row(mi("m"), meanV), mn(2));
const meanEnergy = mean(sub(mi("E"), mi("k")));
const boltzmannEnergy = row(frac(mn(3), mn(2)), sub(mi("k"), mi("B")), mi("T"));
const energyTemperatures = { low: 300, high: 1200 };
const energyTemperatureRatio = energyTemperatures.high / energyTemperatures.low;
const energySpeedRatio = Math.sqrt(energyTemperatureRatio);
const vectorV = '<mover accent="true"><mi>v</mi><mo>→</mo></mover>';

const lessonScenes = [
  { id: "box", title: "立方体の中の気体分子", duration: 7, intro:
    "分子の運動から、まず壁にかかる圧力を求めます。その圧力の式を使うと、気体の内部エネルギーが温度とどう関係するかが分かります。",
  steps: [["一辺 " + inline(mi("L")) + " の容器に、質量 " + inline(mi("m")) + " の同じ分子が " + inline(mi("N")) + " 個入っています。分子間の衝突を省き、壁では弾性反射するモデルを考えます。", row(mi("V"), equal, sup(mi("L"), mn(3)))]] },
  { id: "vector", title: "分子1個の速度を3成分に分ける", duration: 7, intro:
    "青い分子を追います。速度と各成分の矢印は分子の位置から描きます。黄色い輪は、衝突した壁の面に沿って広がります。",
  steps: [
    ["成分の矢印を破線に沿って平行移動し、順につなぐと、最後の先端が速度の矢印の先端に重なります。", row(vectorV, equal, sub(vectorV, mi("x")), plus, sub(vectorV, mi("y")), plus, sub(vectorV, mi("z")))],
    ["反射すると、その壁に垂直な成分だけが反転します。壁に平行な成分はそのままです。", null]
  ] },
  { id: "plane", title: "箱を正面から見て、xy 平面で考える", duration: 7, intro:
    "箱を回して、奥行きの方向から真正面を見ます。同じ分子の運動から奥行きが見えなくなり、画面には横と縦の運動が残ります。",
  steps: [["奥の壁で反射すると奥行きの速度成分は反転します。正面図で見える横と縦の成分は変わりません。", row(op("("), vx, op(","), vy, op(")"))]] },
  { id: "axis", title: "x 軸方向の運動だけを取り出す", duration: 8, intro:
    "左右の壁にいつ当たるかを知るには、横の位置と速度成分だけを追えばよいので、正面図と下の軸を見比べます。",
  steps: [["上下や奥行きの壁に当たっても、横の運動はそのままです。左右の壁では横の速度の符号だけが反転し、その大きさは保たれます。", row(op("|"), vx, op("|"), equal, '<mtext>一定</mtext>')]] },
  { id: "wall", title: "右の壁 S に注目する", duration: 4.2, intro:
    "横の運動で見ていた右端が、立方体の右の壁に当たります。箱を斜めから見直し、色が変わる壁が分子1個から受ける力積を考えます。",
  steps: [["右の壁は " + inline(row(mi("x"), equal, mi("L"))) + " にある正方形です。", row(mi("S"), equal, square(mi("L")))]] },
  { id: "impulse", number: "6a", title: "1回の衝突で分子が受ける力積", duration: 7, intro:
    "右向きを正とし、衝突直前の " + inline(vx) + " を正の値とします。壁に垂直な方向の運動量を比べます。",
  steps: [
    ["衝突前後の運動量は青い矢印です。根元をそろえ、衝突前の先端から衝突後の先端へ向かうと、運動量の変化を表す紫の矢印になります。", row(deltaP, equal, op("("), minus, mv, op(")"), minus, mv, equal, minus, twiceMv)],
    ["分子が受ける力積は、この運動量の変化と同じ向き・大きさです。", row(moleculeImpulse, equal, deltaP, equal, minus, twiceMv)]
  ] },
  { id: "reaction", number: "6b", title: "作用・反作用から壁が受ける力積へ", duration: 8, intro:
    "前の場面と同じ衝突を、立体で拡大してもう一度見ます。接触の瞬間で動きを止めると、壁が分子を左へ押す力と、分子が壁を右へ押す力を比べられます。この二つが作用・反作用です。",
  steps: [
    ["二つの力は、同じ瞬間に、別々の物体に働きます。大きさは等しく、向きは逆です。", null],
    ["力を同じ衝突時間について積み重ねると、二つの力積も同じ大きさで逆向きになります。丸印と実線が分子、四角印と破線が壁の力積です。", row(wallImpulse, equal, minus, moleculeImpulse, equal, twiceMv)]
  ] },
  { id: "return", number: "7", title: "次に同じ壁へ戻るまで", duration: 8, intro:
    "力積は衝突1回分です。壁が平均してどれだけ押されるかを求めるには、その1回分を、同じ壁への衝突と衝突の間の時間で割ります。",
  steps: [
    ["右の壁から出発します。横の速さは一定なので、反対の壁までの距離をその速さで割れば片道の時間が分かります。", row(sub(mi("t"), "<mtext>片道</mtext>"), equal, frac(mi("L"), row(op("|"), vx, op("|"))))],
    ["反対の壁で折り返し、横の速さを保ったまま同じ距離を戻ります。往復距離は一辺の2倍です。", row(dt, equal, frac(row(mn(2), mi("L")), row(op("|"), vx, op("|"))))]
  ] },
  { id: "force", number: "8", title: "1個の分子が壁を押す平均の力", duration: 9, intro:
    "直前の場面で分子が右の壁に戻ったところから、さらに衝突を追います。左の正面図では縦横を同じ縮尺で描いているので、反射しても速さが一定なのを見て取れます。右の壁で衝突すると、グラフの現在位置が山の頂点を通ります。山一つの面積は衝突1回分の力積です。",
  steps: [
    ["衝突1周期の横幅を底辺にし、山と同じ面積になる長方形を描きます。その高さが平均の力です。", row(averageF, dt, equal, wallImpulse)],
    ["力積と衝突間隔を代入します。衝突直前の横の速度成分は正なので、絶対値を外して整理できます。", row(averageF, equal, frac(wallImpulse, dt), equal, frac(twiceMv, frac(row(mn(2), mi("L")), vx)), equal, frac(row(mi("m"), square(vx)), mi("L")))]
  ] },
  { id: "sum", number: "9", title: "N 個の分子が壁を押す力", duration: 10, intro:
    "分子が右の壁に当たるたびに、その場所に力積を表す小さな橙色の矢印が現れます。",
  steps: [
    ["各分子の力積を、その分子が同じ壁に戻るまでの時間で割ると、分子ごとの平均の力になります。図では、その平均の力を中央へ集めて足します。", row(mi("F"), equal, frac(mi("m"), mi("L")), op("("), square(sub(mi("v"), row(mi("x"), op(","), mn(1)))), plus, op("⋯"), plus, square(sub(mi("v"), row(mi("x"), op(","), mi("N")))), op(")"))],
    ["それぞれの横の速度成分を二乗した値の合計は、その二乗の平均を分子の個数倍した値です。", row(mi("F"), equal, frac(row(mi("N"), mi("m"), meanX), mi("L")))]
  ] },
  { id: "pressure", number: "10", title: "壁が受ける圧力", duration: 0, intro:
    "前の場面で求めた、右の壁にかかる平均の力 " + inline(mi("F")) + " を使います。圧力は単位面積あたりの力なので、この力を壁の面積 " + inline(mi("S")) + " で割ります。",
  steps: [
    ["一辺の3乗が容器の体積です。", row(mi("P"), equal, frac(mi("F"), mi("S")), equal, frac(row(mi("N"), mi("m"), meanX), sup(mi("L"), mn(3))), equal, frac(row(mi("N"), mi("m"), meanX), mi("V")))],
    ["熱運動が等方的なら、3方向の成分の二乗平均は等しく、その和は速さの二乗平均です。したがって横の成分の二乗平均はその3分の1です。", row(meanX, equal, frac(meanV, mn(3)))],
    ["これを圧力の式に代入すると、分子の速さと圧力を結ぶ式が得られます。", row(mi("P"), equal, frac(row(mi("N"), mi("m"), meanV), row(mn(3), mi("V"))))]
  ] },
  { id: "energy", number: "11", title: "内部エネルギーと絶対温度", duration: 15, intro:
    "単原子分子理想気体では、分子1個ずつの運動エネルギーをすべて足したものが、気体全体の内部エネルギーです。圧力の式に現れた速さの二乗平均から、分子1個あたりの平均運動エネルギーを求めます。",
  steps: [
    ["圧力の式を体積倍し、理想気体の状態方程式と結びつけます。", row(mi("P"), mi("V"), equal, frac(row(mi("N"), mi("m"), meanV), mn(3)), equal, mi("n"), mi("R"), mi("T"))],
    ["分子1個あたりの平均運動エネルギーです。ここで " + inline(sub(mi("k"), mi("B"))) + " はボルツマン定数です。", row(meanEnergy, equal, energy, equal, frac(mn(3), mn(2)), frac(row(mi("n"), mi("R"), mi("T")), mi("N")), equal, boltzmannEnergy)],
    ["内部エネルギーは、分子の個数 × 分子1個あたりの平均運動エネルギーです。", row(mi("U"), equal, mi("N"), op("×"), meanEnergy, equal, frac(mn(3), mn(2)), mi("n"), mi("R"), mi("T"))],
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

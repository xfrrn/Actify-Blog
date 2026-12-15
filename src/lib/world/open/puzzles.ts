import { line } from "./script.ts";
function pattern(prompt: string, answers: string[], solution: number[], hint: string) {
  return { prompt: line(prompt), keys: answers.map(line), solution, hint: line(hint) };
}
export const puzzles: Record<string, ReturnType<typeof pattern>> = {
  plank: pattern(
    "木条的纹路要连起来。从左端平口开始，凸头只能接凹槽，平口收尾。|Lay the strips left to right. Start flush, match pegs to sockets and end flush.",
    ["凹 ━ 凸|Socket ━ Peg", "凹 ━ 平|Socket ━ Flush", "平 ━ 凸|Flush ━ Peg"],
    [2, 0, 1],
    "先拿左边平的那根，接上两头不平的，最后封口。|Use the flush left piece, the middle strip, then the flush right.",
  ),
  cast: pattern(
    "轴上留着三道齿痕。从最浅的开始，再压最深的，最后是中间那道。|Start with the shallowest notch, then the deepest, then the middle one.",
    ["▇ 深|▇ Deep", "▃ 浅|▃ Shallow", "▅ 中|▅ Middle"],
    [1, 0, 2],
    "浅、深、中。|Shallow, deep, middle.",
  ),
  flash: pattern(
    "雾中信标上写着，两短一长。试试转镜。|The reflector said two short lights and one long.",
    ["━━ 长光|━━ Long", "• 短光|• Short"],
    [1, 1, 0],
    "短光按两次，长光按一次。|Tap short twice, then long.",
  ),
  books: pattern(
    "给孩子看一棵梨树的一生，从发芽开始。|Show the life of a pear tree, starting with a seedling.",
    ["金梨|Pear", "绿芽|Sprout", "白花|Blossom"],
    [1, 2, 0],
    "先发芽，再开花，最后结果。|Sprout, blossom, pear.",
  ),
  gear: pattern(
    "找六个齿的零件，再选与它咬合的三齿小轮。|Find a wheel with six teeth, then a smaller one with half as many.",
    ["⚙ Ⅳ|⚙ Ⅳ ", "⚙ Ⅲ|⚙ Ⅲ ", "⚙ Ⅵ|⚙ Ⅵ "],
    [2, 1],
    "Ⅵ 是六，Ⅲ 是三。|VI is six, III is three.",
  ),
  seats: pattern(
    "第一条船先上老师和两名学生。第二条船先上船长，再接余下两个小孩。|Board the teacher and two pupils. Put the captain in the second boat before the two little ones.",
    ["幼儿 ×2|Two little ones", "老师|Teacher", "船长|Captain", "学生 ×2|Two pupils"],
    [1, 3, 2, 0],
    "老师、学生、船长、幼儿。|Teacher, pupils, captain, little ones.",
  ),
  stamps: pattern(
    "先是送信人的船，再是守夜人的灯，最后才是自己的家。|First the carrier’s boat, then the keeper’s light, finally home.",
    ["灯塔|Light", "木屋|Cabin", "邮船|Boat"],
    [2, 0, 1],
    "船、灯、屋。|Boat, light, cabin.",
  ),
  bells: pattern(
    "枝头的小鸟唱了四个音，由低到高，再低一点。低、中、高、中。|Play the birdsong, low, middle, high, middle.",
    ["高 ♪|High ♪", "中 ♫|Mid ♫", "低 ♩|Low ♩"],
    [2, 1, 0, 1],
    "低 → 中 → 高 → 中|Low → Mid → High → Mid",
  ),
  stars: pattern(
    "北斗的勺柄先向东，再向北弯，尾端折向西。|Trace the handle east, curve north and finish west.",
    ["↑ 北|↑ N", "← 西|← W", "→ 东|→ E", "↓ 南|↓ S"],
    [2, 0, 1],
    "东 → 北 → 西|E → N → W",
  ),
  weaving: pattern(
    "红线压过两条蓝线，末尾用红线打结。|A red thread surrounds two blue ones. Close with red.",
    ["蓝|Blue", "红|Red"],
    [1, 0, 0, 1],
    "红、蓝、蓝、红|Red, blue, blue, red",
  ),
};
export function solves(id: string, input: number[]) {
  const p = puzzles[id];
  return !!p && input.length === p.solution.length && input.every((a, i) => a === p.solution[i]);
}

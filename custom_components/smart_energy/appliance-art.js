// HEM's own appliance drawings: two tones, and the part that does the work moves while the appliance draws power.
// A layer is [role, path, movement]: b body, p panel, l line, d dot, v coloured part, s coloured line.
const R = (x, y, w, h, r = 0) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}`
  + `H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
const C = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const drop = (x, y, s = 1) => `M${x} ${y}c${2.5 * s} ${3.2 * s} ${4 * s} ${5.4 * s} ${4 * s} ${7 * s}a${4 * s} ${4 * s} 0 0 1 ${-8 * s} 0`
  + `c0 ${-1.6 * s} ${1.5 * s} ${-3.8 * s} ${4 * s} ${-7 * s}Z`;
const blades = (x, y) => `M${x} ${y}q-1-6.5 5-6q.5 4.5-5 6ZM${x} ${y}q6 2.5 2.500 7.500q-4-1.5-2.500-7.500ZM${x} ${y}q-5 4.5-7.500-1q3.500-3 7.500 1Z`;
const heat = (x, y) => [["s", `M${x - 6} ${y}c-1.500-2 1.500-3.500 0-6`, "rise 0"], ["s", `M${x} ${y}c-1.500-2 1.500-3.500 0-6`, "rise .5"],
  ["s", `M${x + 6} ${y}c-1.500-2 1.500-3.500 0-6`, "rise 1"]];

export const ART = {
  washer: ["#5cc4ff", [["b", R(9, 5, 30, 38, 5)], ["l", "M9 15H39"], ["d", C(14, 10, 1.6) + C(19, 10, 1.6)], ["v", R(27, 8.5, 8, 3, 1.5)],
    ["p", C(24, 29, 10)], ["v", "M15.600 30c2.800-2.600 5.600-2.600 8.400 0s5.600 2.600 8.400 0a8.400 8.400 0 0 1-16.800 0Z", "slosh 24 29"]]],
  tumbler: ["#ff9f5a", [["b", R(9, 5, 30, 38, 5)], ["l", "M9 15H39"], ["d", C(14, 10, 1.6)], ["v", R(27, 8.5, 8, 3, 1.5)], ["p", C(24, 29, 10)],
    ["s", "M20 34c-2.500-3.500 2.500-6 0-10", "rise 0"], ["s", "M24.500 34c-2.500-3.500 2.500-6 0-10", "rise .3"], ["s", "M29 34c-2.500-3.500 2.500-6 0-10", "rise .6"]]],
  dishwasher: ["#4fd8d0", [["b", R(9, 6, 30, 37, 4)], ["l", "M9 15H39"], ["v", R(14, 9, 8, 3, 1.5)], ["d", C(34, 10.5, 1.6)], ["p", R(13, 19, 22, 19, 3)],
    ["l", "M17 34h14M19 34v-8M24 34v-10M29 34v-8"], ["v", drop(19, 21, .5), "fall 0"], ["v", drop(29, 21, .5), "fall .6"]]],
  iron: ["#ffb36b", [["b", "M6 35Q8 22 22 21H36Q42 21 42 28V35Z"], ["l", "M17 21Q18 11 28 11H35Q40 11 40 17V22M5 39H43"], ["v", C(29, 29, 3)],
    ["s", "M13 42v3", "fall 0"], ["s", "M24 42v3", "fall .4"], ["s", "M35 42v3", "fall .8"]]],

  coffee: ["#d8a374", [["b", R(9, 6, 30, 11, 3)], ["b", "M29 17H39V39H29Z"], ["b", R(9, 38, 30, 6, 2)], ["d", C(15, 11.5, 1.8) + C(21, 11.5, 1.8)],
    ["l", "M17 17h6v3h-6z"], ["p", "M13 27H26V32Q26 38 19.500 38T13 32Z"], ["l", "M26 28.500h1Q30 29 29 31.500Q28.500 33 25.500 33"],
    ["v", "M14.700 31h9.600v1Q24.300 36.300 19.500 36.300T14.700 32Z"], ["s", "M20 19.500v3", "drip 0"]]],
  kettle: ["#62b8ff", [["b", "M15 17H31L34.500 38Q35 42 31 42H15Q11 42 11.500 38Z"],
    ["l", "M33 21h3.500Q42 21.500 41 28Q40 33.500 34 34M15 21L7 17L12.800 28M19 17Q19 13 23 13Q27 13 27 17"],
    ["v", "M13.200 30c3.200-2.600 6.500-2.600 9.800 0s6.500 2.600 9.800 0L34 37.500Q34.400 40 32 40H14Q11.600 40 12 37.500Z", "bob 0"],
    ["s", "M20 9c-1.800-2 1.800-3.500 0-6", "rise 0"], ["s", "M26 9c-1.800-2 1.800-3.500 0-6", "rise .7"]]],
  toaster: ["#ffcb81", [["v", "M13 21V12Q13 8 17 8H20Q24 8 24 12V21Z", "bob 0"], ["v", "M26 21V12Q26 8 30 8H31Q35 8 35 12V21Z", "bob .6"],
    ["b", R(6, 21, 36, 19, 7)], ["l", "M12 43h5M31 43h5M34 27v7"], ["d", C(34, 30, 2.2)], ["s", "M13 33h12", "glow 0"]]],
  oven: ["#ffb347", [["b", R(6, 8, 36, 33, 4)], ["l", "M6 17H42"], ["d", C(12, 12.5, 1.8) + C(36, 12.5, 1.8)], ["v", R(19, 11, 10, 3, 1.5)],
    ["p", R(11, 22, 26, 14, 3)], ["s", "M15 31c2-3.500 4-3.500 6 0s4 3.500 6 0s4-3.500 6 0", "glow 0"]]],
  hob: ["#ff8a65", [["b", R(5, 8, 38, 32, 4)], ["p", C(16, 20, 7)], ["p", C(32, 20, 7)], ["s", C(16, 20, 3.4), "glow 0"], ["s", C(32, 20, 3.4), "glow .7"],
    ["d", C(14, 34, 1.5) + C(20, 34, 1.5) + C(28, 34, 1.5) + C(34, 34, 1.5)]]],
  microwave: ["#ffc46b", [["b", R(4, 10, 40, 28, 4)], ["p", R(8, 14, 25, 20, 3)], ["d", C(38.5, 17, 1.6) + C(38.5, 23, 1.6)], ["v", R(36, 29, 5, 4, 1.5)],
    ["l", "M13 30h15M10 41h5M33 41h5"], ["v", "M15 30q5.500-7 11 0Z"], ["s", "M15 21q2.500-2.500 5 0t5 0t2.500 0", "rise 0"]]],
  airfryer: ["#ffa45c", [["b", "M13 12Q13 5 24 5T35 12L38 40Q38 44 34 44H14Q10 44 10 40Z"], ["v", R(19, 11, 10, 5, 2)], ["p", R(13, 27, 22, 12, 4)],
    ["l", "M19 33h10"], ...heat(24, 24)]],

  fridge: ["#7fd0ff", [["b", R(12, 4, 24, 40, 5)], ["l", "M12 18H36M17 9v5M17 23v8"],
    ["s", "M27 26v11M22.200 28.800l9.600 5.500M31.800 28.800l-9.600 5.500", "turn 27 31.500"]]],
  freezer: ["#9ad9ff", [["b", R(10, 4, 28, 39, 4)], ["l", "M10 19H38M10 31H38M20 25h8M20 37h8M14 43v3M34 43v3"],
    ["s", "M24 7v9M20.100 9.300l7.800 4.500M27.900 9.300l-7.800 4.500", "turn 24 11.500"]]],

  heater: ["#ff8a65", [["b", R(12, 3, 24, 37, 11)], ["l", "M18 40v6M30 40v6"], ["p", C(24, 14, 5)], ["l", "M24 14l2.600-2.600"],
    ["s", "M17 27c2.300-3 4.700-3 7 0s4.700 3 7 0", "wave 0"], ["s", "M17 33c2.300-3 4.700-3 7 0s4.700 3 7 0", "wave .8"]]],
  ac: ["#7fd6ff", [["b", R(4, 9, 40, 17, 5)], ["l", "M9 20H39"], ["d", C(38, 15, 1.4)], ["v", R(9, 13, 9, 3, 1.5)],
    ["s", "M14 31q0 5-3 8", "fall 0"], ["s", "M24 31v9", "fall .4"], ["s", "M34 31q0 5 3 8", "fall .8"]]],
  heatpump: ["#7ee0b5", [["b", R(4, 9, 40, 30, 4)], ["p", C(19, 24, 11)], ["v", blades(19, 24), "spin 19 24"], ["d", C(19, 24, 1.8)],
    ["l", "M34 17h6M34 22h6M34 27h6M34 32h6M11 39v4M37 39v4"]]],
  valve: ["#ff9f7a", [["b", R(14, 26, 20, 17, 5)], ["l", "M19 26v-5h10v5M17 33h14"], ["p", C(24, 12, 7)], ["d", C(24, 12, 1.8)], ["l", "M24 12l4-3"]]],
  heating: ["#ff7f6b", [["b", R(7, 15, 8, 25, 3.5) + R(16, 15, 8, 25, 3.5) + R(25, 15, 8, 25, 3.5) + R(34, 15, 8, 25, 3.5)],
    ["l", "M15 20h1M24 20h1M33 20h1M15 35h1M24 35h1M33 35h1M11 40v4M38 40v4"], ...heat(24, 11)]],
  dehumidifier: ["#63e0c0", [["b", R(17, 6, 26, 36, 7)], ["l", "M23 13h14M23 17.500h14M21 42v3M39 42v3"], ["p", C(30, 30, 10)], ["v", blades(30, 30), "spin 30 30"], ["d", C(30, 30, 1.8)],
    ["v", drop(8, 8, .9), "wave 0"], ["v", drop(9.5, 21, .65), "wave .7"], ["v", drop(6.5, 31, .8), "wave 1.1"]]],
  humidifier: ["#72d8f0", [["b", "M12 23H36V37Q36 43 30 43H18Q12 43 12 37Z"], ["l", "M19 23v-4h10v4"],
    ["v", "M14.500 32q4.750-3 9.500 0t9.500 0V37q0 3.800-4 3.800H18.500q-4 0-4-3.800Z", "bob 0"],
    ["s", "M19 15c-3-3 2-5 0-9", "rise 0"], ["s", "M24 14c-3-3 2-6 0-10", "rise .5"], ["s", "M29 15c-3-3 2-5 0-9", "rise 1"]]],
  fan: ["#8fe3ff", [["p", C(24, 20, 16)], ["v", "M24 20q-3-13 8-12q2 8-8 12ZM24 20q12.500 4 5 12q-7-3-5-12ZM24 20q-10 8.500-13-1q6-6 13 1Z", "spin 24 20"],
    ["d", C(24, 20, 2.6)], ["l", "M24 36v6M15 43h18"]]],
  extractor: ["#8fe3ff", [["b", R(6, 6, 36, 36, 8)], ["p", C(24, 24, 13.5)],
    ["v", "M24 24q-3-11 7-10q1.500 7-7 10ZM24 24q11 3 10 10q-7 1.500-10-10ZM24 24q3 11-7 10q-1.500-7 7-10ZM24 24q-11-3-10-10q7-1.500 10 10Z", "spin 24 24"],
    ["d", C(24, 24, 2.8) + C(11, 11, 1.2) + C(37, 11, 1.2) + C(11, 37, 1.2) + C(37, 37, 1.2)]]],
  recuperation: ["#86e3a0", [["b", R(5, 11, 38, 26, 4)], ["l", "M14 11V5M34 11V5M14 37v6M34 37v6"], ["s", "M11 19H33M29 15l4 4-4 4", "wave 0"],
    ["l", "M37 29H15M19 25l-4 4 4 4", "wave .8"]]],
  circulation: ["#5fd0ff", [["l", "M3 27h9M36 27h9M12 19v16M36 19v16"], ["b", C(24, 27, 12)], ["v", blades(24, 27), "spin 24 27"], ["d", C(24, 27, 2)],
    ["s", "M15 10q9-7 18 0M33 10l-5.500.500M33 10l-1-5.500", "glow 0"]]],

  pool: ["#4fc3ff", [["p", R(5, 24, 38, 18, 5)], ["l", "M27 30V11q0-5 6-4M37 30V11q0-5 6-4M27 16h10M27 23h10"],
    ["s", "M9 31q3.500-3 7 0t7 0", "wave 0"], ["s", "M10 37q3.500-3 7 0t7 0t7 0t7 0", "wave .8"]]],
  spa: ["#6fd3e8", [["b", "M7 25H41L38 39Q37 43 33 43H15Q11 43 10 39Z"], ["l", "M4 25H44"], ["s", "M13 31q2.750-2.500 5.500 0t5.500 0t5.500 0t5.500 0", "wave 0"],
    ["v", C(15, 18, 2.6), "rise 0"], ["v", C(24, 13, 3.4), "rise .6"], ["v", C(33, 18, 2.2), "rise 1.2"]]],
  sauna: ["#ffa06a", [["b", R(12, 25, 24, 18, 3)], ["l", "M18 30v8M24 30v8M30 30v8M15 43v3M33 43v3"],
    ["v", C(17.5, 22, 3.6) + C(25, 20.5, 4.4) + C(31.5, 22.5, 3.2)], ...heat(24, 13)]],
  well: ["#58b7ff", [["b", "M7 17Q7 10 17 10T27 17V34Q27 40 17 40T7 34Z"], ["p", C(17, 22, 5.5)], ["l", "M17 22l3-2.500M11 40v4M23 40v4M27 32h5"],
    ["b", R(32, 27, 12, 13, 3)], ["l", "M38 27v-5M34 40v4M42 40v4"], ["v", drop(38, 7), "fall 0"]]],
  sump: ["#6fa8ff", [["b", R(14, 14, 17, 24, 5)], ["l", "M22.500 14V6H37v5M18 21h9"], ["v", drop(37, 14, .8), "fall 0"],
    ["s", "M4 35q3.500-3 7 0t7 0", "wave 0"], ["s", "M4 42q3.500-3 7 0t7 0t7 0t7 0t7 0", "wave .8"]]],
  pump: ["#4fa8ff", [["b", R(22, 19, 20, 17, 3)], ["l", "M28 19v17M33 19v17M38 19v17"], ["b", C(16, 27.5, 11)],
    ["l", "M2 27.500h3M12 16.700V7h9M2 23v9M21 4v6M9 42h33M16 38.500V42M36 36v6"],
    ["v", "M16 27.500Q15 21 21 21.500Q22 26 16 27.500ZM16 27.500Q22 30 19 34.500Q15 33 16 27.500ZM16 27.500Q11 32.500 8.500 27Q12 23.500 16 27.500Z", "spin 16 27.500"]]],
  irrigation: ["#7fdc8a", [["b", R(18, 34, 12, 9, 2)], ["l", "M24 34V23M19 23h10M4 44h10M34 44h10"], ["s", "M21 20C17 9 10 9 6 17", "glow 0"],
    ["s", "M27 20C31 9 38 9 42 17", "glow .7"], ["v", drop(8, 21, .55), "fall 0"], ["v", drop(40, 21, .55), "fall .6"], ["v", drop(24, 7, .55), "fall .3"]]],
  mower: ["#8ee06f", [["b", "M7 33Q7 19 22 18Q41 18 42 33V35H7Z"], ["p", C(14, 36, 5)], ["p", C(35, 36, 5)], ["v", R(21, 23, 11, 5, 2.5), "glow 0"],
    ["s", "M3 45l2-3 2 3M19 45l2-3 2 3M27 45l2-3 2 3M42 45l2-3 2 3", "wave 0"]]],

  ebike: ["#b6e35a", [["p", C(11, 34, 8)], ["p", C(37, 34, 8)], ["l", "M11 34L19 22H32L37 34M19 22L24 34H11M24 34L32 22M15 18h7M32 22l-2-6h5"],
    ["v", "M28 2l-7 9h4l-2 7 8-10h-4Z", "glow 0"]]],
  tools: ["#9be57a", [["b", R(6, 13, 33, 23, 4)], ["l", "M39 20h4v9h-4"], ["v", R(11, 18, 6, 13, 1.5), "glow 0"], ["v", R(19.5, 18, 6, 13, 1.5), "glow .5"],
    ["v", R(28, 18, 6, 13, 1.5), "glow 1"]]],
  vacuum: ["#93e27e", [["b", C(24, 25, 18)], ["p", C(24, 22, 8)], ["l", "M10.500 16Q24 3.500 37.500 16"], ["v", C(24, 22, 3)], ["d", C(17, 35, 1.7) + C(31, 35, 1.7)],
    ["l", "M8.500 37.500L4 40M9.500 39L7 44M8 36L2.500 36.500", "brush 8.500 37.500"]]],
  wallbox: ["#91e9a1", [["b", R(10, 4, 24, 36, 6)], ["p", R(15, 9, 14, 9, 2)], ["v", "M24 21l-6 8h5l-2 7 7-9h-5Z", "glow 0"],
    ["l", "M34 22h4q4 0 4 4v10q0 4-4 4M15 40v5M29 40v5"]]],

  tv: ["#b79cff", [["b", R(4, 8, 40, 27, 3)], ["p", R(7.5, 11.5, 33, 20, 1.5)], ["v", "M20.500 16.500L29.500 21.500L20.500 26.500Z", "beat 24 21.500"],
    ["s", "M11 18.500L15.500 14.500", "glow .5"], ["l", "M24 35v6M15 42h18"]]],
  audio: ["#d59cff", [["b", R(12, 4, 24, 40, 5)], ["p", C(24, 13, 4)], ["p", C(24, 30, 9)], ["v", C(24, 30, 4), "beat 24 30"],
    ["s", "M41 16q5 8 0 16", "glow 0"], ["s", "M7 16q-5 8 0 16", "glow .7"]]],
  console: ["#a9a9ff", [["b", "M14 14H34Q42 14 44 28Q46 40 39 39Q35 38 31 31H17Q13 38 9 39Q2 40 4 28Q6 14 14 14Z"], ["l", "M11 22h9M15.500 17.500v9"],
    ["v", C(33, 18.5, 2.2), "glow 0"], ["v", C(37.5, 23, 2.2), "glow .5"], ["v", C(28.5, 23, 2.2), "glow 1"]]],
  computer: ["#8fb8ff", [["b", R(7, 7, 34, 25, 3)], ["p", R(10.5, 10.5, 27, 18, 1.5)], ["b", "M6 35H42L45 40H3Z"], ["s", "M15 15.500h9", "glow 0"],
    ["s", "M15 19.500h16", "glow .4"], ["s", "M15 23.500h6", "glow .8"]]],
  printer: ["#c3a5ff", [["l", "M9 43V7H39V43M5 43h38M9 17h30"], ["b", R(18, 13, 12, 9, 2), "wave 0"], ["l", "M24 22v4", "wave 0"],
    ["v", "M17 43v-5h3v-6h8v6h3v5Z", "glow 0"]]],
  router: ["#7fc8ff", [["b", R(5, 29, 38, 12, 4)], ["l", "M11 29V15M37 29V15M11 44h4M33 44h4"], ["d", C(12, 35, 1.6) + C(18, 35, 1.6)], ["v", C(35, 35, 2.2), "glow 0"],
    ["s", "M19 19q5-5 10 0", "glow 0"], ["s", "M15 13q9-9 18 0", "glow .7"]]],
  server: ["#8fd0e8", [["b", R(9, 5, 30, 11, 3)], ["b", R(9, 19, 30, 11, 3)], ["b", R(9, 33, 30, 11, 3)], ["v", C(15, 10.5, 2), "glow 0"],
    ["v", C(15, 24.5, 2), "glow .5"], ["v", C(15, 38.5, 2), "glow 1"], ["l", "M23 10.500h11M23 24.500h11M23 38.500h11"]]],
  security: ["#ff8f9c", [["l", "M7 8h34"], ["b", R(11, 8, 26, 11, 3)], ["p", "M11 19a13 14 0 0 0 26 0Z"], ["v", C(24, 24, 4.2), "beat 24 24"],
    ["v", C(31.5, 13.5, 2), "glow 0"], ["s", "M10 40q14 8 28 0", "glow .7"]]],
  satellite: ["#c5a6f6", [["b", "M8 10A20 20 0 0 0 36 38Z"], ["l", "M22 24L33 13M18 33v10M9 44h19"], ["v", C(35, 11, 3.2)],
    ["s", "M35 3q10 0 10 10", "glow .7"], ["s", "M35 6.500q6.500 0 6.500 6.500", "glow 0"]]],

  aquarium: ["#55d6c9", [["b", R(4, 9, 40, 33, 3)], ["l", "M4 16H44M11 42q-2-7 2-10q2-3 0-6"],
    ["v", "M16 29q6-7.500 13 0q-7 7.500-13 0ZM29 29l6-5v10Z", "wave 0"], ["s", C(38, 30, 1.5), "rise 0"], ["s", C(36, 23, 2), "rise .8"]]],
  light: ["#ffe07a", [["b", "M24 7a12 12 0 0 1 7 21.700V33H17v-4.300A12 12 0 0 1 24 7Z"], ["l", "M18 37h12M20 41h8"], ["s", "M20 20l4 5 4-5M24 25v8", "glow 0"],
    ["s", "M5 19h4M39 19h4M10 6l3 3M38 6l-3 3", "glow .7"]]],
  other: ["#a1c8f4", [["b", R(7, 7, 34, 34, 10)], ["p", C(24, 24, 12)], ["d", C(19, 24, 2.4) + C(29, 24, 2.4)], ["l", "M24 14v3M24 31v3"],
    ["v", C(36, 12, 2.4), "glow 0"]]],
};

export function artSvg(kind) {
  const layers = (ART[kind] ?? ART.other)[1].map(([role, path, move]) => {
    const drawn = `<path class="${role}" d="${path}"/>`;
    if (!move) return drawn;
    const [name, ...at] = move.split(" ");
    // Turning parts turn round their own middle; the others start one after another.
    const how = at.length === 2 ? `transform-origin:${at[0]}px ${at[1]}px` : `animation-delay:-${at[0]}s`;
    return `<g class="m ${name}" style="${how}">${drawn}</g>`;
  });
  return `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">${layers.join("")}</svg>`;
}

// Puts the drawing into its holder; the same one stays, so a running movement does not start over.
export function showArt(holder, kind) {
  holder.hidden = !kind;
  if (!kind || holder.dataset.kind === kind) return;
  holder.dataset.kind = kind;
  holder.innerHTML = artSvg(kind);
}

// The colour comes from --glyph, the outline from --art-ink. Movement runs only inside [data-drawing].
export const artStyles = `
  .art { display:grid; place-items:center; line-height:0; }
  .art[hidden] { display:none; }
  .art svg { width:var(--art-size,30px); height:var(--art-size,30px); overflow:visible; }
  .art path { stroke-linecap:round; stroke-linejoin:round; }
  .art .b { fill:var(--glyph); fill-opacity:.16; stroke:var(--art-ink,#eaf2fb); stroke-width:2; }
  .art .p { fill:var(--art-shade,#0b1726); fill-opacity:.55; stroke:var(--art-ink,#eaf2fb); stroke-width:1.7; }
  .art .l { fill:none; stroke:var(--art-ink,#eaf2fb); stroke-width:1.7; }
  .art .d { fill:var(--art-ink,#eaf2fb); }
  .art .v { fill:var(--glyph); }
  .art .s { fill:none; stroke:var(--glyph); stroke-width:2.2; }
  .art .m { transform-box:view-box; }
  [data-drawing] .art .spin { animation:art-turn 1s linear infinite; }
  [data-drawing] .art .turn { animation:art-turn 6s linear infinite; }
  [data-drawing] .art .brush { animation:art-turn .9s linear infinite; }
  [data-drawing] .art .slosh { animation:art-slosh 1.6s ease-in-out infinite alternate; }
  [data-drawing] .art .rise { animation:art-rise 1.8s ease-in-out infinite; }
  [data-drawing] .art .fall { animation:art-fall 1.2s ease-in infinite; }
  [data-drawing] .art .drip { animation:art-drip 1s ease-in infinite; }
  [data-drawing] .art .glow { animation:art-glow 1.4s ease-in-out infinite alternate; }
  [data-drawing] .art .bob { animation:art-bob 1.3s ease-in-out infinite alternate; }
  [data-drawing] .art .beat { animation:art-beat 1.6s ease-in-out infinite; }
  [data-drawing] .art .wave { animation:art-wave 1.4s ease-in-out infinite alternate; }
  @keyframes art-turn { to { transform:rotate(360deg); } }
  @keyframes art-slosh { from { transform:rotate(-28deg); } to { transform:rotate(28deg); } }
  @keyframes art-rise { 0% { transform:translateY(1.5px); opacity:.15; } 50% { opacity:1; } 100% { transform:translateY(-2.5px); opacity:.15; } }
  @keyframes art-fall { 0% { transform:translateY(-1.5px); opacity:0; } 30% { opacity:1; } 100% { transform:translateY(5px); opacity:0; } }
  @keyframes art-drip { 0% { transform:translateY(-1px); opacity:0; } 25% { opacity:1; } 100% { transform:translateY(8px); opacity:0; } }
  @keyframes art-glow { from { opacity:.25; } to { opacity:1; } }
  @keyframes art-bob { from { transform:translateY(.9px); } to { transform:translateY(-.9px); } }
  @keyframes art-beat { 50% { transform:scale(1.14); } }
  @keyframes art-wave { from { transform:translateX(-1.8px); } to { transform:translateX(1.8px); } }
  @media (prefers-reduced-motion:reduce) { .art .m { animation:none !important; } }
`;

/* The Duel rivals: eight animals drawn on the mascot's skeleton, so the cat's rig and every fighting pose work on
   them unchanged. Same shape format as mascot.js (t, f, d, g, m, k) and the same part names and pivots.
   Body, eyes, expressions, arm and feet are the cat's own shapes in new colours; ears, tails, markings, beaks,
   horns and manes are drawn per animal. Order in each list is back to front. Order of FIGHTERS matches RIVALS. */
const FIGHTERS = (function () {
  const M = MASCOT;
  const c = (i, f, more) => Object.assign({}, M[i], { f: f }, more || {});
  const P = (d, f, g) => (g ? { t: "path", f: f, d: d, g: g } : { t: "path", f: f, d: d });
  const S = (d, f, w, g) => (g ? { t: "stroke", f: f, w: w, d: d, g: g } : { t: "stroke", f: f, w: w, d: d });
  const E = (x, y, rx, ry, f, g, r) => (g ? { t: "ellipse", f: f, x: x, y: y, rx: rx, ry: ry, r: r || 0, g: g } : { t: "ellipse", f: f, x: x, y: y, rx: rx, ry: ry, r: r || 0 });
  const DARK = "#3a2a2c";
  const body = (col, shade, belly) => [c(6, col), c(7, shade)].concat(belly ? [c(8, belly)] : []);
  const feet = (col) => [c(2, col), c(3, col)];
  const arm = (col, pad) => [c(17, col), c(18, pad), c(19, pad), c(20, pad), c(21, pad)];
  const armL = (col, line) => [c(22, col), c(23, line)];
  const eyes = (white, pupil) => [c(27, white || "#fdf5ec"), c(28, pupil || DARK), c(29, white || "#fdf5ec"), c(30, pupil || DARK)];
  const expr = (line, tongue, pale) => [c(31, line), c(32, line), c(33, line), c(34, line), c(38, line), c(39, tongue || "#f2601f")].concat([40, 41, 42, 43, 44, 45].map((i) => c(i, pale || line))); // 40 to 45: squeezed, spiral and crossed eyes (pale on the panda's black patches)
  const smile = (line, tongue) => (tongue ? [c(35, tongue)] : []).concat([c(36, line)]);
  const nose = (col, rx, ry) => [c(37, col, rx ? { rx: rx, ry: ry } : {})];
  const brows = (col) => [S("M 396 404 L 618 446", col, 32, "nose"), S("M 792 384 L 992 326", col, 32, "nose")];
  const blush = (col) => [E(392, 668, 50, 28, col, "", -8), E(1046, 566, 42, 26, col, "", -8)];

  /* 1. Wūguī, the tortoise: shell on its back, a red headband */
  const tortoise = [].concat(
    [P("M 340 900 C 270 885 180 915 140 985 C 215 1005 300 995 356 962 Z", "#68a644", "tail")],
    feet("#68a644"),
    [E(560, 640, 474, 502, "#7a4d24", "", -8), E(560, 640, 440, 468, "#a8743c", "", -8),
      S("M 132 470 L 262 520", "#86562a", 18), S("M 112 660 L 258 660", "#86562a", 18), S("M 150 850 L 275 800", "#86562a", 18),
      S("M 250 300 L 345 372", "#86562a", 18), S("M 430 190 L 480 268", "#86562a", 18), S("M 250 1000 L 340 925", "#86562a", 18)],
    body("#86c25a", "#68a644", "#f3e7b0"),
    [S("M 640 905 C 760 880 900 880 1000 908", "#dccb86", 13), S("M 815 772 L 815 1040", "#dccb86", 13)],
    blush("#f2a58c"),
    arm("#86c25a", "#b3df8b"), armL("#86c25a", "#68a644"),
    [S("M 432 322 C 600 300 800 268 968 284", "#d94a3a", 46),
      P("M 446 300 C 380 270 320 280 262 236 C 290 320 370 348 446 346 Z", "#d94a3a", "leaf"),
      P("M 440 336 C 380 340 320 372 290 430 C 350 430 410 400 452 362 Z", "#b93a2c", "leaf")],
    eyes(), expr(DARK), smile(DARK, "#e8694a"), nose(DARK)
  );

  /* 2. Xióngmāo, the panda */
  const INK = "#2e2a2c";
  const panda = [].concat(
    [E(300, 890, 74, 64, "#ded7ca", "tail")],
    feet(INK),
    [E(392, 300, 112, 108, INK, "earL"), E(962, 212, 106, 102, INK, "earR")],
    body("#faf6ee", "#ded7ca"),
    [E(500, 545, 152, 176, INK, "", 22), E(906, 472, 142, 166, INK, "", -30)],
    blush("#f6b7b0"),
    arm(INK, "#5c5759"), armL(INK, "#1f1c1d"),
    [P("M 642 168 C 610 62 455 28 360 96 C 368 190 520 245 642 168 Z", "#6fb04a", "leaf"), S("M 458 122 C 512 96 572 98 612 120", "#4f8d24", 18, "leaf")],
    eyes(), expr(INK, 0, "#fdf5ec"), smile(INK, "#f2788a"), nose(INK, 28, 19)
  );

  /* 3. Tùzi, the rabbit: long ears, buck teeth */
  const rabbit = [].concat(
    [E(296, 905, 88, 82, "#ffffff", "tail")],
    feet("#cfc4e0"),
    [P("M 318 470 C 250 300 230 60 290 -90 C 310 -130 350 -130 372 -92 C 440 40 480 220 500 380 Z", "#ece4f5", "earL"),
      P("M 345 400 C 300 270 285 80 318 -40 C 332 -70 350 -60 362 -30 C 410 80 445 230 462 350 Z", "#f4a3b8", "earL"),
      P("M 800 270 C 800 120 850 -90 930 -190 C 955 -215 990 -205 998 -170 C 1030 -40 1030 150 1000 330 Z", "#ece4f5", "earR"),
      P("M 850 250 C 852 130 885 -50 938 -140 C 952 -160 968 -150 972 -128 C 992 -20 990 130 970 280 Z", "#f4a3b8", "earR")],
    body("#ece4f5", "#cfc4e0", "#ffffff"),
    blush("#f6b3c4"),
    arm("#ece4f5", "#f4a3b8"), armL("#ece4f5", "#cfc4e0"),
    eyes(), expr(DARK),
    [c(36, DARK), P("M 690 574 L 744 568 L 746 628 C 746 644 722 646 718 630 C 716 646 694 648 692 632 Z", "#ffffff", "mouth"), S("M 717 576 L 718 628", "#d8cfe6", 7, "mouth")],
    nose("#ee7fa0", 22, 15)
  );

  /* 4. Hóuzi, the monkey: pale face, round ears, curled tail */
  const monkey = [].concat(
    [S("M 350 900 C 200 925 85 825 108 700 C 125 606 222 588 250 660 C 270 715 216 752 184 716", "#8a5230", 48, "tail")],
    feet("#8a5230"),
    [E(252, 572, 100, 112, "#a8683a", "earL"), E(252, 572, 60, 70, "#f3d3a6", "earL"),
      E(1132, 462, 92, 104, "#a8683a", "earR"), E(1132, 462, 54, 64, "#f3d3a6", "earR")],
    body("#a8683a", "#8a5230", "#f3d3a6"),
    [P("M 700 332 C 600 288 400 330 370 520 C 350 650 450 706 520 722 C 560 800 640 832 730 826 C 830 820 900 770 925 692 C 1010 660 1082 570 1052 440 C 1022 300 860 268 780 318 C 750 336 725 342 700 332 Z", "#f3d3a6")],
    blush("#f0a98a"),
    arm("#a8683a", "#f3d3a6"), armL("#a8683a", "#8a5230"),
    [P("M 596 222 C 606 132 656 92 700 66 C 690 118 720 140 762 108 C 760 160 782 192 806 220 Z", "#8a5230", "leaf")],
    eyes(), expr(DARK), smile(DARK, "#e8694a"), nose(DARK, 14, 9)
  );

  /* 5. Mǎ, the horse: mane, muzzle, hooves */
  const HAIR = "#5a3320";
  const horse = [].concat(
    [P("M 350 820 C 230 760 110 820 90 950 C 80 1040 130 1110 200 1130 C 180 1070 200 1030 250 1010 C 240 1060 270 1090 330 1090 C 300 1040 320 990 370 960 Z", HAIR, "tail")],
    feet("#4a2c1c"),
    [c(4, "#c07c46"), c(5, "#c07c46"),
      P("M 520 200 C 380 200 250 330 220 480 C 250 470 265 480 262 520 C 215 570 205 650 225 720 C 250 700 270 710 275 750 L 400 600 L 560 260 Z", HAIR)],
    body("#c07c46", "#9d6034"),
    [P("M 690 215 C 742 215 762 300 742 400 C 732 452 700 452 690 400 C 670 320 660 230 690 215 Z", "#f6e7d2"),
      E(735, 642, 214, 152, "#ecc9a0", "", -8)],
    [c(15, "#e0a878"), c(16, "#e0a878")],
    [c(17, "#c07c46"), E(1214, 452, 66, 52, "#4a2c1c", "arm", -18)], armL("#c07c46", "#9d6034"),
    [P("M 560 232 C 600 120 720 90 802 150 C 762 190 760 262 700 332 C 690 270 640 250 600 300 C 610 260 590 242 560 232 Z", HAIR, "leaf")],
    eyes(), expr(DARK),
    [S("M 660 702 C 710 742 780 736 822 690", DARK, 15, "mouth")],
    [E(668, 606, 16, 24, DARK, "nose", -8), E(802, 584, 16, 24, DARK, "nose", -8)]
  );

  /* 6. Lǎohǔ, the tiger: stripes, fangs, a hard stare */
  const tiger = [].concat(
    [c(0, "#f7a02c"), c(1, "#e2861a"),
      S("M 262 700 C 240 790 250 900 276 980", DARK, 30, "tail"),
      P("M 152 716 C 100 760 84 850 100 922 C 120 962 152 972 162 950 C 130 880 130 790 172 712 Z", DARK, "tail")],
    feet("#e2861a"),
    [E(392, 306, 110, 104, "#f7a02c", "earL"), E(962, 222, 104, 98, "#f7a02c", "earR")],
    body("#f7a02c", "#e2861a", "#fff3df"),
    [c(9, DARK), c(10, DARK), c(11, DARK), c(12, DARK),
      S("M 640 216 C 652 262 652 300 640 342", DARK, 28), S("M 722 208 C 730 250 730 290 722 332", DARK, 28), S("M 802 222 C 802 256 796 286 786 316", DARK, 28),
      S("M 282 772 C 330 760 372 772 402 796", DARK, 30), S("M 1124 642 C 1086 640 1050 656 1026 682", DARK, 30),
      E(640, 592, 98, 72, "#fff3df", "", -8), E(796, 568, 98, 72, "#fff3df", "", -8)],
    [E(398, 318, 60, 56, "#fff3df", "earL"), E(954, 236, 56, 52, "#fff3df", "earR")],
    arm("#f7a02c", "#fff3df"), armL("#f7a02c", "#e2861a"),
    eyes("#fff6c9"), expr(DARK),
    [c(36, DARK), P("M 672 574 L 700 572 L 688 618 Z", "#ffffff", "mouth"), P("M 734 568 L 762 564 L 750 612 Z", "#ffffff", "mouth")],
    nose("#e9788a", 22, 15), brows(DARK)
  );

  /* 7. Lǎoyīng, the eagle: white head, hooked beak, wings */
  const eagle = [].concat(
    [P("M 350 800 C 250 780 150 800 90 860 C 140 880 150 900 100 950 C 160 960 180 980 150 1030 C 240 1030 320 1000 360 950 Z", "#573829", "tail")],
    feet("#f6b21d"),
    body("#6e4b38", "#573829"),
    [P("M 690 205 C 930 205 1140 400 1140 660 L 1080 722 L 1010 666 L 940 736 L 860 680 L 780 756 L 700 700 L 620 770 L 540 716 L 460 776 L 390 716 L 310 762 L 268 700 C 258 420 450 205 690 205 Z", "#fbf7f0"),
      S("M 600 884 C 620 914 660 914 680 884", "#8f684d", 15), S("M 770 872 C 790 902 830 902 850 872", "#8f684d", 15), S("M 688 972 C 708 1002 748 1002 768 972", "#8f684d", 15)],
    [P("M 1050 660 C 1070 520 1150 400 1250 340 C 1262 400 1250 430 1300 420 C 1300 480 1280 510 1325 520 C 1310 580 1280 610 1300 640 C 1230 700 1150 740 1080 748 Z", "#573829", "arm"),
      S("M 1096 690 C 1120 590 1170 500 1230 440", "#8f684d", 18, "arm"),
      P("M 330 770 C 250 800 200 880 190 980 C 250 990 300 960 335 960 C 390 985 420 930 410 870 C 400 820 370 780 330 770 Z", "#573829")],
    [P("M 616 222 C 600 140 640 80 692 58 C 690 110 720 122 762 90 C 772 150 772 190 784 226 Z", "#fbf7f0", "leaf")],
    eyes("#ffe9a0"), expr(DARK),
    [P("M 640 520 C 700 488 780 488 822 520 C 832 580 790 642 740 692 C 735 650 700 630 660 610 C 640 585 632 550 640 520 Z", "#f6b21d", "mouth"),
      S("M 664 606 C 700 624 728 646 740 684", "#d68f10", 12, "mouth")],
    [E(762, 542, 11, 8, DARK, "nose")], brows(DARK)
  );

  /* 8. Lóng, the dragon: horns, mane, whiskers, spines */
  const dragon = [].concat(
    [S("M 350 900 C 220 940 100 880 90 760", "#2f9070", 74, "tail"),
      P("M 40 782 C 20 700 60 620 112 580 C 110 640 150 660 172 702 C 160 762 100 802 40 782 Z", "#e8553d", "tail")],
    feet("#2f9070"),
    [P("M 380 380 C 340 290 330 180 350 90 C 365 60 395 70 395 100 C 392 150 400 200 420 240 C 440 200 440 160 470 150 C 495 150 495 180 485 200 C 470 250 470 310 490 350 Z", "#f1dcae", "earL"),
      P("M 870 250 C 880 170 910 80 960 20 C 980 0 1005 15 1000 45 C 985 90 985 130 990 165 C 1020 135 1040 110 1070 115 C 1090 125 1085 150 1065 165 C 1020 200 1000 250 990 300 Z", "#f1dcae", "earR"),
      P("M 300 420 L 186 378 L 262 524 Z", "#f08a2c"), P("M 264 600 L 138 600 L 264 722 Z", "#f08a2c"), P("M 286 800 L 174 842 L 322 902 Z", "#f08a2c")],
    body("#3fae84", "#2f9070", "#f6d77a"),
    [S("M 615 882 C 740 852 900 852 1005 886", "#e0b548", 13), S("M 612 962 C 740 936 900 936 1005 964", "#e0b548", 13),
      E(735, 628, 194, 128, "#6fd0a6", "", -8)],
    arm("#3fae84", "#fdf5ec"), armL("#3fae84", "#2f9070"),
    [P("M 540 242 C 560 150 620 100 692 88 C 680 130 700 150 742 130 C 740 170 770 180 812 170 C 790 210 800 240 822 262 C 720 215 630 215 540 242 Z", "#e8553d", "leaf")],
    eyes("#fff2a8"), expr(DARK),
    [S("M 560 642 C 470 652 400 702 380 782", "#f6d77a", 15, "mouth"), S("M 915 602 C 1000 600 1060 642 1086 712", "#f6d77a", 15, "mouth"),
      S("M 640 692 C 700 732 790 726 836 676", DARK, 15, "mouth"),
      P("M 668 704 L 694 714 L 676 750 Z", "#ffffff", "mouth"), P("M 790 704 L 816 690 L 808 732 Z", "#ffffff", "mouth")],
    [E(676, 592, 13, 19, DARK, "nose", -8), E(792, 572, 13, 19, DARK, "nose", -8)], brows(DARK)
  );

  return [tortoise, panda, rabbit, monkey, horse, tiger, eagle, dragon];
})();

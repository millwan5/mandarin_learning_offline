/* The mascot: an orange cat that is also a mandarin orange. One list of shapes, drawn back to front,
   used by the app (as SVG) and by tools/make_icons.py (for the app icon). Keep it valid JSON after the "=".
   t: path | stroke | ellipse.  f: colour.  w: stroke width.  r: rotation in degrees.
   m: only for this mood.  g: neighbouring shapes with the same g form one moving part
   (eyes blink, arm waves, tail wags, leaf sways, ears twitch). A part may come back later in the list (each ear
   has a back half behind the head and an inner half in front); both move together.  k: "pupil" follows your finger.
   Moods "sleep" (closed sleepy eyes) and "wow" (open mouth) are only shown during animations. */
const MASCOT = [
  {"t": "path", "f": "#ff8a1f", "d": "M 340 740 C 250 660 105 700 95 830 C 88 950 220 1005 350 960 Z", "g": "tail"},
  {"t": "path", "f": "#ef6c10", "d": "M 98 860 C 105 960 225 1000 350 960 C 310 930 280 880 290 830 C 215 800 140 815 98 860 Z", "g": "tail"},
  {"t": "ellipse", "f": "#f47a14", "x": 515, "y": 1098, "rx": 95, "ry": 48, "r": 0, "g": "feet"},
  {"t": "ellipse", "f": "#f47a14", "x": 935, "y": 1088, "rx": 100, "ry": 48, "r": 0, "g": "feet"},
  {"t": "path", "f": "#ff8a1f", "d": "M 300 480 C 280 390 285 290 312 248 C 326 228 350 230 374 246 C 440 288 490 330 530 370 Z", "g": "earL"},
  {"t": "path", "f": "#ff8a1f", "d": "M 810 250 C 855 195 912 152 950 133 C 970 123 985 132 989 152 C 1003 215 1018 290 1022 350 Z", "g": "earR"},
  {"t": "path", "f": "#ff8a1f", "d": "M 690 205 C 930 205 1140 400 1140 660 C 1140 920 960 1100 700 1100 C 440 1100 262 920 262 650 C 262 400 450 205 690 205 Z"},
  {"t": "path", "f": "#f67a14", "d": "M 262 650 C 262 920 440 1100 700 1100 C 800 1100 890 1072 960 1025 C 880 1060 790 1070 700 1062 C 480 1045 320 890 300 650 C 295 600 300 560 310 520 C 275 560 262 600 262 650 Z"},
  {"t": "path", "f": "#fcd39b", "d": "M 640 800 C 740 750 900 750 985 800 C 1030 850 1020 960 960 1010 C 880 1050 720 1050 640 1030 C 580 990 580 860 640 800 Z"},
  {"t": "path", "f": "#f0700f", "d": "M 278 572 C 320 560 368 566 400 590 C 358 612 310 616 276 606 Z"},
  {"t": "path", "f": "#f0700f", "d": "M 280 652 C 326 636 380 642 414 668 C 376 692 326 698 288 690 Z"},
  {"t": "path", "f": "#f0700f", "d": "M 1076 432 C 1042 420 1004 428 980 452 C 1010 470 1048 474 1082 462 Z"},
  {"t": "path", "f": "#f0700f", "d": "M 1104 508 C 1067 494 1024 500 996 526 C 1028 546 1072 552 1108 540 Z"},
  {"t": "stroke", "f": "#f0700f", "w": 16, "d": "M 690 236 C 705 232 722 236 735 246"},
  {"t": "stroke", "f": "#f0700f", "w": 16, "d": "M 590 262 C 600 256 615 256 628 262"},
  {"t": "path", "f": "#fcc98c", "d": "M 322 440 C 306 380 308 318 326 284 C 334 270 348 272 362 282 C 396 306 426 334 452 362 C 400 378 355 404 322 440 Z", "g": "earL"},
  {"t": "path", "f": "#fcc98c", "d": "M 850 228 C 884 198 924 172 950 160 C 962 154 971 160 973 172 C 981 208 986 244 986 276 C 945 250 898 234 850 228 Z", "g": "earR"},
  {"t": "path", "f": "#ff9024", "d": "M 1050 660 C 1062 540 1130 428 1216 408 C 1284 398 1306 470 1282 550 C 1252 642 1180 718 1080 748 Z", "g": "arm"},
  {"t": "ellipse", "f": "#fcd39b", "x": 1188, "y": 512, "rx": 40, "ry": 31, "r": -18, "g": "arm"},
  {"t": "ellipse", "f": "#fcd39b", "x": 1158, "y": 466, "rx": 15, "ry": 17, "r": -20, "g": "arm"},
  {"t": "ellipse", "f": "#fcd39b", "x": 1200, "y": 452, "rx": 15, "ry": 17, "r": 0, "g": "arm"},
  {"t": "ellipse", "f": "#fcd39b", "x": 1238, "y": 470, "rx": 15, "ry": 17, "r": 20, "g": "arm"},
  {"t": "path", "f": "#ff8a1f", "d": "M 330 770 C 280 820 280 915 335 960 C 390 985 420 930 410 870 C 400 820 370 780 330 770 Z"},
  {"t": "stroke", "f": "#ef6c10", "w": 14, "d": "M 338 772 C 286 822 284 912 338 958"},
  {"t": "path", "f": "#8fb82e", "d": "M 642 168 C 610 62 455 28 360 96 C 368 190 520 245 642 168 Z", "g": "leaf"},
  {"t": "stroke", "f": "#4f8d24", "w": 18, "d": "M 458 122 C 512 96 572 98 612 120", "g": "leaf"},
  {"t": "stroke", "f": "#8a5514", "w": 40, "d": "M 652 218 C 648 160 660 110 682 70"},
  {"t": "ellipse", "f": "#fdf5ec", "x": 515, "y": 525, "rx": 116, "ry": 119, "r": -8, "m": "happy", "g": "eyeL"},
  {"t": "ellipse", "f": "#4a2327", "x": 548, "y": 528, "rx": 58, "ry": 73, "r": -6, "m": "happy", "g": "eyeL", "k": "pupil"},
  {"t": "ellipse", "f": "#fdf5ec", "x": 893, "y": 455, "rx": 106, "ry": 116, "r": -8, "m": "happy", "g": "eyeR"},
  {"t": "ellipse", "f": "#4a2327", "x": 860, "y": 458, "rx": 57, "ry": 70, "r": -6, "m": "happy", "g": "eyeR", "k": "pupil"},
  {"t": "stroke", "f": "#4a2327", "w": 30, "d": "M 415 560 Q 515 420 615 545", "m": "cheer", "g": "cheerL"},
  {"t": "stroke", "f": "#4a2327", "w": 30, "d": "M 800 485 Q 893 350 985 470", "m": "cheer", "g": "cheerR"},
  {"t": "stroke", "f": "#4a2327", "w": 30, "d": "M 425 525 Q 515 600 605 520", "m": "sleep", "g": "sleepL"},
  {"t": "stroke", "f": "#4a2327", "w": 30, "d": "M 808 455 Q 893 528 978 448", "m": "sleep", "g": "sleepR"},
  {"t": "path", "f": "#f2601f", "d": "M 670 562 C 690 574 745 572 764 558 C 770 606 748 634 716 634 C 688 634 664 606 670 562 Z", "g": "mouth"},
  {"t": "stroke", "f": "#4a2327", "w": 15, "d": "M 652 545 C 662 574 702 574 715 546 C 730 574 770 572 780 540", "g": "mouth"},
  {"t": "ellipse", "f": "#4a2327", "x": 714, "y": 522, "rx": 11, "ry": 8, "r": 0, "g": "nose"},
  {"t": "ellipse", "f": "#4a2327", "x": 716, "y": 596, "rx": 46, "ry": 54, "r": 0, "m": "wow", "g": "mouthO"},
  {"t": "ellipse", "f": "#f2601f", "x": 716, "y": 626, "rx": 28, "ry": 17, "r": 0, "m": "wow", "g": "mouthO"}
];

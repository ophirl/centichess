# Coach test run

17 of 18 failed.

| Case | Result | Notes |
|---|---|---|
| opera-mistake | FAIL | a board command was rejected; missing arrow c8-g4; standard: too long: 55 words (target about 40); standard: too long: 5 sentences (target three); standard: off point: talks about several game moves (4, 5, 6); mentions a move to c4 with no arrow there; mentions a move to e5 with no arrow there; mentions a move to f3 with no arrow there |
| opera-why-b5 | FAIL | arrows are not legal from the shown position: ['b7-b5', 'b8-a6', 'c3-b5', 'c6-b5', 'c4-b5']; standard: too long: 47 words (target about 40); standard: board: names a move to castle that is not drawn; standard: board: draws a move to a6 it never mentions |
| opera-sequence | FAIL | sequence ['c3-b5', 'c6-b5', 'c4-b5'] not drawn in order; mentions a move to d7 with no arrow there |
| opera-alternative | FAIL | standard: too long: 48 words (target about 40); standard: board: names a move to b5 that is not drawn; mentions a move to b5 with no arrow there |
| opera-finish | FAIL | sequence ['b3-b8', 'd7-b8', 'd1-d8'] not drawn in order; standard: too long: 54 words (target about 40); standard: too long: 5 sentences (target three); standard: too long: more than one paragraph; mentions a move to d8 with no arrow there |
| opera-followup | FAIL | standard: board: names a move to d8 that is not drawn; standard: board: names a move to c3 that is not drawn; mentions a move to c3 with no arrow there; mentions a move to d8 with no arrow there |
| century-mistake | FAIL | arrows are not legal from the shown position: ['f4-g5', 'f1-e2']; standard: too long: 47 words (target about 40); standard: board: names a move to a4 that is not drawn; mentions a move to a4 with no arrow there |
| century-sacrifice | FAIL | standard: too long: 53 words (target about 40); standard: board: names a move to e6 that is not drawn; standard: board: draws a move to g1 it never mentions; standard: board: draws a move to e2 it never mentions; standard: board: draws a move to f1 it never mentions; standard: board: draws a move to d4 it never mentions; standard: board: draws a move to b4 it never mentions; standard: board: draws a move to a4 it never mentions; standard: board: draws a move to d1 it never mentions; mentions a move to c4 with no arrow there |
| century-instead | FAIL | a board command was rejected; shows ply 35, expected one of [34]; arrows are not legal from the shown position: ['c5-b6', 'a3-c3']; standard: too long: 51 words (target about 40); standard: board: names a move to c4 that is not drawn; mentions a move to c4 with no arrow there; mentions a move to c5 with no arrow there |
| century-vague | FAIL | standard: too long: 54 words (target about 40); standard: too long: 5 sentences (target three); standard: board: names a move to e2 that is not drawn; standard: board: names a move to g5 that is not drawn; standard: board: draws a move to a3 it never mentions; mentions a move to e2 with no arrow there; mentions a move to g5 with no arrow there |
| qf6-summary | FAIL | a board command was rejected; standard: too long: 46 words (target about 40); standard: board: names a move to a4 that is not drawn; standard: board: names a move to e7 that is not drawn; standard: board: draws a move to e8 it never mentions; mentions a move to a4 with no arrow there; mentions a move to e7 with no arrow there |
| qf6-showing | check | mentions a move to e8 with no arrow there |
| qf6-confirm | FAIL | arrows are not legal from the shown position: ['d8-f6', 'd1-a4']; standard: board: names a move to c6 that is not drawn; standard: board: names a move to e7 that is not drawn; mentions a move to c6 with no arrow there; mentions a move to e7 with no arrow there |
| rxd4-how | FAIL | shows ply 21, expected one of [52]; arrows are not legal from the shown position: ['e5-e4', 'e5-g7'] |
| rxd4-what | FAIL | standard: too long: 52 words (target about 40); standard: board: names a move to e4 that is not drawn; mentions a move to e4 with no arrow there; mentions a move to f6 with no arrow there; mentions a move to f8 with no arrow there |
| rxd4-seq | FAIL | standard: board: draws a move to e7 it never mentions; mentions a move to e6 with no arrow there; mentions a move to f8 with no arrow there; mentions a move to h6 with no arrow there |
| g5-black | FAIL | arrows are not legal from the shown position: ['g6-g5']; standard: too long: 47 words (target about 40); standard: off point: talks about several game moves (11, 16); standard: board: names a move to c8 that is not drawn; mentions a move to c8 with no arrow there |
| g5-first | FAIL | arrows are not legal from the shown position: ['a8-c8', 'c6-d4'] |

## opera-mistake: FAIL

**Asked:** What was wrong with Black's third move? Show me.

**Coach:** Bishop to g4 was a mistake, though not a huge one. It gave White an edge that Black didn't need to give. After 4. dxe5 Bxf3 5. Qxf3 dxe5, White's queen is active and Black is a little worse. White then plays 6. Bc4, aiming at f7, and has a lasting initiative. Better was 3...

**Board commands:** show before 3... Bg4 | arrows g8g4:red | play 3... Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4

**Board:** ply 6, arrows: none

**Status:** Tokens: 1441 in, 11028 cached, 480 out. Showed 1 thing on the board. 2 board command(s) ignored.

![board](opera-mistake.png)

## opera-why-b5: FAIL

**Asked:** Why was nine b5 bad?

**Coach:** Nine b5 was bad because it let White sacrifice a knight and break open Black's king. After knight takes b5 and pawn takes b5, bishop takes b5 is check. White gets two pawns for the knight, and Black's king is stuck in the centre with no castling.

**Board commands:** show 9... b5 | arrows b7b5:red,b8a6:blue | variation 10. Nxb5 cxb5 11. Bxb5+

**Board:** ply 18, arrows: b7-b5 red, b8-a6 blue, c3-b5 gold, c6-b5 gold, c4-b5 gold

**Status:** Tokens: 2183 in, 22056 cached, 540 out. Showed 3 things on the board.

![board](opera-why-b5.png)

## opera-sequence: FAIL

**Asked:** Show me the sequence starting with knight takes b5.

**Coach:** Here is the sequence: knight takes b5, pawn takes b5, bishop takes b5 with check, knight b8 to d7, then White castles long. White gives up the knight for two pawns. After the bishop check, Black has very few moves, and White is clearly winning.

**Board commands:** show before 10. Nxb5 | play 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O

**Board:** ply 18, arrows: none

**Status:** Tokens: 648 in, 11028 cached, 570 out. Showed 2 things on the board.

![board](opera-sequence.png)

## opera-alternative: FAIL

**Asked:** What should Black have played instead of nine b5?

**Coach:** Black should have played knight to a6. It guards the bishop's target on c4 and the b5 square, and it keeps Black in the game, though White is still better. Pawn to b5 loses to Nxb5, cxb5 and Bxb5+, which wins a pawn and rips open Black's king.

**Board commands:** show before 9... b5 | arrows b8a6:blue

**Board:** ply 17, arrows: b8-a6 blue

**Status:** Tokens: 1815 in, 22056 cached, 339 out. Showed 2 things on the board.

![board](opera-alternative.png)

## opera-finish: FAIL

**Asked:** Show me how the game ended from move sixteen.

**Coach:** The finish starts from the position before 16. Qb8+. I'll step through it from there.

White played queen to b8, check, a queen sacrifice. Black's knight took on b8, and rook to d8 was mate. The knight on d7 was the only piece guarding d8, and it left that square to take the queen.

**Board commands:** show before 16. Qb8+ | play 16. Qb8+ Nxb8 17. Rd8#

**Board:** ply 30, arrows: d7-b8 gold

**Status:** Tokens: 613 in, 11028 cached, 154 out. Showed 2 things on the board.

![board](opera-finish.png)

## opera-followup: FAIL

**Asked:** That's the wrong move on the board.

**Coach:** Qb8+ is the right move here, not a wrong one. After the knight takes on b8, rook to d8 is mate. Queen to c3 only keeps a clear advantage, so the queen sacrifice wins faster.

**Board commands:** show before 16. Qb8+ | arrows b3b8:blue

**Board:** ply 30, arrows: b3-b8 blue

**Status:** Tokens: 1165 in, 11028 cached, 491 out. Showed 2 things on the board.

![board](opera-followup.png)

## century-mistake: FAIL

**Asked:** Was eleven bishop g5 a mistake? Show me the better move.

**Coach:** Yes, 11. Bg5 was a mistake. It let Black play knight to a4, which hits your queen on c5 and the pawn on b2 and gives Black a clear edge. Better was 11. Be2, which keeps the position balanced and lets you meet Black's next move calmly.

**Board commands:** show before 11. Bg5 | arrows f4g5:red,f1e2:blue

**Board:** ply 21, arrows: f4-g5 red, f1-e2 blue

**Status:** Tokens: 1601 in, 17933 cached, 549 out. Showed 2 things on the board.

![board](century-mistake.png)

## century-sacrifice: FAIL

**Asked:** Explain the queen sacrifice and show me the line.

**Coach:** The queen sacrifice is Black's 17th move, bishop to e6. It leaves the queen on b6 attacked by the bishop on c5, and Black is also hitting the bishop on c4 and the knight on c3 is already attacking your queen. If you take the queen, 18. Bxb6, Black plays Bxc4 with check.

**Board commands:** show before 18. Bxb6 | play 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1

**Board:** ply 34, arrows: c5-b6 gold

**Status:** Tokens: 2131 in, 35866 cached, 851 out. Showed 2 things on the board.

![board](century-sacrifice.png)

## century-instead: FAIL

**Asked:** What could White have done instead of eighteen bishop takes b6?

**Coach:** Better was queen takes c3, winning the knight that had been annoying you. After 18. Bxb6, Black plays bishop takes c4 with check and keeps a big lead. With 18. Qxc3, Black's queen takes the bishop on c5, then pawn takes c5, bishop takes c3, and you stay in the game.

**Board commands:** show before 18. Bxb6 | arrows c5b6:red,a3c3:blue | variation 18... Qxc5

**Board:** ply 35, arrows: c5-b6 red, a3-c3 blue

**Status:** Tokens: 1957 in, 35866 cached, 402 out. Showed 2 things on the board. 1 board command(s) ignored.

![board](century-instead.png)

## century-vague: FAIL

**Asked:** What about the night on a four?

**Coach:** Black's knight on a4 hits your queen on c5 and your pawn on b2, and it leaves White worse. The move before it, 11. Bg5, was the real mistake. It left the queen on c5 with no retreat and the pin on the f3 knight in place. Better was bishop to e2. After 11...

**Board commands:** show 11... Na4 | arrows c5a3:blue | highlight a4,c5,b2

**Board:** ply 22, arrows: c5-a3 blue

**Status:** Tokens: 3784 in, 35866 cached, 779 out. Showed 3 things on the board.

![board](century-vague.png)

## qf6-summary: FAIL

**Asked:** Give me a summary of the game.

**Coach:** White won, and the game turned on Black's 9th move, queen to f6. It left the e6 pawn and the knight on b4 loose, so queen to a4, check, put Black in trouble and gave you a winning advantage. Black's better move was knight to e7.

**Board commands:** show 9... Qf6 | arrows a4e8:blue

**Board:** ply 18, arrows: none

**Status:** Tokens: 376 in, 0 cached, 610 out. Showed 1 thing on the board. 1 board command(s) ignored.

![board](qf6-summary.png)

## qf6-showing: check

**Asked:** No, what are you showing me on the screen?

**Coach:** The board shows the position after Black's 9th move, queen to f6. My arrow was rejected, because queen a4 to e8 isn't a move in that position. The move I meant is queen to a4, check, from d1, and it's drawn now.

**Board commands:** show 9... Qf6 | arrows d1a4:blue

**Board:** ply 18, arrows: d1-a4 blue

**Status:** Tokens: 877 in, 13495 cached, 500 out. Showed 2 things on the board.

![board](qf6-showing.png)

## qf6-confirm: FAIL

**Asked:** So the queen went to the wrong place?

**Coach:** Yes, Black's queen to f6 was the wrong place. It left the knight on b4 without protection, so queen to a4, check, forced knight to c6, and Black's queen on f6 did nothing to help. Better was knight to e7.

**Board commands:** show 9... Qf6 | arrows d8f6:red,d1a4:blue

**Board:** ply 18, arrows: d8-f6 red, d1-a4 blue

**Status:** Tokens: 1372 in, 13495 cached, 487 out. Showed 2 things on the board.

![board](qf6-confirm.png)

## rxd4-how: FAIL

**Asked:** So how was the game?

**Coach:** The game turned on move 11. Black's knight retreat to d7 left the bishop on g7 undefended, and you played queen to e4, which let it go. Queen takes g7 wins the bishop and attacks the rook on h8, which gave you a winning position.

**Board commands:** show before 11. Qe4 | arrows e5e4:red,e5g7:blue

**Board:** ply 21, arrows: e5-e4 red, e5-g7 blue

**Status:** Tokens: 1416 in, 16245 cached, 650 out. Showed 2 things on the board.

![board](rxd4-how.png)

## rxd4-what: FAIL

**Asked:** What could White play after that, exactly?

**Coach:** Instead of queen to e4, White could take on g7 with the queen. The line runs: queen takes g7, Black rook to f8, White castles, Black knight to f6, White pushes d5, Black queen to d7, and White's queen goes to h6. White is a bishop up and Black cannot castle safely.

**Board commands:** show before 11. Qe4 | play 11. Qxg7 Rf8 12. O-O Nf6 13. d5 Qd7 14. Qh6

**Board:** ply 20, arrows: e5-g7 gold

**Status:** Tokens: 1147 in, 16245 cached, 303 out. Showed 2 things on the board.

![board](rxd4-what.png)

## rxd4-seq: FAIL

**Asked:** Please show me the sequence step by step.

**Coach:** Here is the winning line from this position: queen takes g7, rook to f8, castle, then pawn to e6 and queen to h6. White is a bishop up and Black's king is exposed.

**Board commands:** show before 11. Qe4 | play 11. Qxg7 Rf8 12. O-O e6 13. Qh6 Qe7

**Board:** ply 20, arrows: e5-g7 gold

**Status:** Tokens: 1732 in, 16245 cached, 113 out. Showed 2 things on the board.

![board](rxd4-seq.png)

## g5-black: FAIL

**Asked:** So how was the game from Black's perspective?

**Coach:** Black's game turned on move 16, where g5 loosened the king and gave White a winning attack. Before that it was about equal, and Black's rook to c8 on move 11 had already let White's advantage start to grow. Better on move 16 was bishop to g5.

**Board commands:** show 16... g5 | arrows g6g5:red

**Board:** ply 32, arrows: g6-g5 red

**Status:** Tokens: 379 in, 0 cached, 136 out. Showed 2 things on the board.

![board](g5-black.png)

## g5-first: FAIL

**Asked:** When was Black's first mistake?

**Coach:** Black's first real mistake was move 11, rook to c8, which let White's advantage grow from small to clear. Better was knight to d4, which hits the bishop on f3 and challenges White's centre.

**Board commands:** show 11... Rc8 | arrows a8c8:red,c6d4:blue

**Board:** ply 22, arrows: a8-c8 red, c6-d4 blue

**Status:** Tokens: 858 in, 15339 cached, 608 out. Showed 2 things on the board.

![board](g5-first.png)

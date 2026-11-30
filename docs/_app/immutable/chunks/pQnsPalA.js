var e=`// Demo: classic demoscene effects, one after another, round and round.
//
// No input is needed. Output port 0 counts frames and port 1 shows which part is running.
// Best watched at Real time speed.
//
// The parts:
//   1. starfield     flying through 3D stars, under the title
//   2. plasma        sine waves added together, with colour cycling
//   3. tunnel        a textured tunnel, from a table of angle and depth for every cell
//   4. interference  the rings around two moving points, crossing
//   5. rotozoomer    a turning, zooming tiled texture
//   6. dot torus     512 points of a ring doughnut, turning in 3D
//   7. solid         a flat-shaded icosahedron in front of copper bars
//   8. scroller      a sine-wave scroll text over a dark plasma
//
// The starfield and the torus draw single pixels. The other parts draw on a grid of 64 x 64 cells of
// 4 x 4 pixels. The ILF-GFX cannot be read back and has no second buffer, so \`shown\` keeps the
// colour of every cell as it is on the screen. Each frame is worked out one row at a time into
// \`row\`, and flush_row() sends only the cells that changed. That keeps the picture steady
// (nothing is ever cleared and redrawn) and makes slowly changing parts fast.
//
// Between them the tables (the cell colours, the tunnel or the texture, the font, the stars and
// the sines) take nearly all of the RAM.

#define GRID 64                 // cells across and down
#define CELL 4                  // pixels across and down a cell
#define UNKNOWN 255             // in \`shown\`: not known what is on the screen there

enum part { STARFIELD = 1, PLASMA, TUNNEL, INTERFERENCE, ROTOZOOMER, TORUS, SOLID, SCROLLER };

// ---- Tables ---------------------------------------------------------------------------------

// sin(2 * pi * n / 256) * 32767
int sine[256] = {
    0, 804, 1608, 2410, 3212, 4011, 4808, 5602, 6393, 7179, 7962, 8739, 9512, 10278, 11039, 11793,
    12539, 13279, 14010, 14732, 15446, 16151, 16846, 17530, 18204, 18868, 19519, 20159, 20787, 21403, 22005, 22594,
    23170, 23731, 24279, 24811, 25329, 25832, 26319, 26790, 27245, 27683, 28105, 28510, 28898, 29268, 29621, 29956,
    30273, 30571, 30852, 31113, 31356, 31580, 31785, 31971, 32137, 32285, 32412, 32521, 32609, 32678, 32728, 32757,
    32767, 32757, 32728, 32678, 32609, 32521, 32412, 32285, 32137, 31971, 31785, 31580, 31356, 31113, 30852, 30571,
    30273, 29956, 29621, 29268, 28898, 28510, 28105, 27683, 27245, 26790, 26319, 25832, 25329, 24811, 24279, 23731,
    23170, 22594, 22005, 21403, 20787, 20159, 19519, 18868, 18204, 17530, 16846, 16151, 15446, 14732, 14010, 13279,
    12539, 11793, 11039, 10278, 9512, 8739, 7962, 7179, 6393, 5602, 4808, 4011, 3212, 2410, 1608, 804,
    0, -804, -1608, -2410, -3212, -4011, -4808, -5602, -6393, -7179, -7962, -8739, -9512, -10278, -11039, -11793,
    -12539, -13279, -14010, -14732, -15446, -16151, -16846, -17530, -18204, -18868, -19519, -20159, -20787, -21403, -22005, -22594,
    -23170, -23731, -24279, -24811, -25329, -25832, -26319, -26790, -27245, -27683, -28105, -28510, -28898, -29268, -29621, -29956,
    -30273, -30571, -30852, -31113, -31356, -31580, -31785, -31971, -32137, -32285, -32412, -32521, -32609, -32678, -32728, -32757,
    -32767, -32757, -32728, -32678, -32609, -32521, -32412, -32285, -32137, -31971, -31785, -31580, -31356, -31113, -30852, -30571,
    -30273, -29956, -29621, -29268, -28898, -28510, -28105, -27683, -27245, -26790, -26319, -25832, -25329, -24811, -24279, -23731,
    -23170, -22594, -22005, -21403, -20787, -20159, -19519, -18868, -18204, -17530, -16846, -16151, -15446, -14732, -14010, -13279,
    -12539, -11793, -11039, -10278, -9512, -8739, -7962, -7179, -6393, -5602, -4808, -4011, -3212, -2410, -1608, -804
};

unsigned wave[256];             // the same sine as 0..255, for the effects that only add them up

void make_wave() {
    unsigned i;
    for (i = 0; i < 256; i++) wave[i] = ((unsigned)sine[i] + 32768) >> 8;
}

unsigned rng = 1;

unsigned next_random() {
    rng = rng * 25173 + 13849;
    return rng;
}

// ---- Font: 5 x 7 pixels, a word per row, the leftmost pixel in bit 4 ---------------------------

#define GLYPH_W 5
#define GLYPH_H 7
#define SPACE 36

unsigned font[46][GLYPH_H] = {
    {0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001},    // A
    {0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110},    // B
    {0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110},    // C
    {0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110},    // D
    {0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111},    // E
    {0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000},    // F
    {0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111},    // G
    {0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001},    // H
    {0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110},    // I
    {0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100},    // J
    {0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001},    // K
    {0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111},    // L
    {0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001},    // M
    {0b10001, 0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001},    // N
    {0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110},    // O
    {0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000},    // P
    {0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101},    // Q
    {0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001},    // R
    {0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110},    // S
    {0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100},    // T
    {0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110},    // U
    {0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100},    // V
    {0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010},    // W
    {0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001},    // X
    {0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100},    // Y
    {0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111},    // Z
    {0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110},    // 0
    {0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110},    // 1
    {0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111},    // 2
    {0b11111, 0b00010, 0b00100, 0b00010, 0b00001, 0b10001, 0b01110},    // 3
    {0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010},    // 4
    {0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110},    // 5
    {0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110},    // 6
    {0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000},    // 7
    {0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110},    // 8
    {0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100},    // 9
    {0, 0, 0, 0, 0, 0, 0},                                              // space
    {0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000},    // -
    {0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100},    // .
    {0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100},    // !
    {0b00000, 0b01100, 0b01100, 0b00000, 0b01100, 0b01100, 0b00000},    // :
    {0b00000, 0b00100, 0b10101, 0b01110, 0b10101, 0b00100, 0b00000},    // *
    {0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b00100, 0b01000},    // ,
    {0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000},    // /
    {0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b00000, 0b00100},    // ?
    {0b01100, 0b00100, 0b01000, 0b00000, 0b00000, 0b00000, 0b00000}     // '
};

// Which entry of \`font\` draws a character. Anything without a glyph is a space.
unsigned glyph_of(unsigned c) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= 'a' && c <= 'z') return c - 'a';
    if (c >= '0' && c <= '9') return c - '0' + 26;
    switch (c) {
    case '-': return 37;
    case '.': return 38;
    case '!': return 39;
    case ':': return 40;
    case '*': return 41;
    case ',': return 42;
    case '/': return 43;
    case '?': return 44;
    case '\\'': return 45;
    }
    return SPACE;
}

// Draw text straight to the screen, each pixel of the font a square of \`scale\` pixels.
void draw_text(unsigned x, unsigned y, char *text, unsigned scale, unsigned color) {
    unsigned *glyph;
    unsigned r, bits, px, i, j, step = (GLYPH_W + 1) * scale;
    for (; *text; text++, x += step) {
        glyph = font[glyph_of(*text)];
        for (r = 0; r < GLYPH_H; r++) {
            bits = glyph[r];
            for (px = x; bits; bits = (bits << 1) & 31, px += scale) {
                if (!(bits & 16)) continue;
                for (j = 0; j < scale; j++)
                    for (i = 0; i < scale; i++) pixel(px + i, y + r * scale + j, color);
            }
        }
    }
}

// ---- The cell grid ----------------------------------------------------------------------------

unsigned shown[GRID * GRID];    // colour of every cell on the screen, or UNKNOWN
unsigned row[GRID];             // the row being worked out

// flush_row() runs 64 times a frame in every chunky part, so its loop over the 64 cells is
// written out in full: TIMES_64(m) is m(0) m(1) ... m(63). With the cell number a constant
// there is no loop to count, and the cell's address and pixel coordinates are worked out when
// compiling rather than while running.
#define TIMES_8(m, i) m(i) m(i + 1) m(i + 2) m(i + 3) m(i + 4) m(i + 5) m(i + 6) m(i + 7)
#define TIMES_64(m) \\
    TIMES_8(m, 0) TIMES_8(m, 8) TIMES_8(m, 16) TIMES_8(m, 24) \\
    TIMES_8(m, 32) TIMES_8(m, 40) TIMES_8(m, 48) TIMES_8(m, 56)

// Four pixels across, from (x, y)
#define FOUR_PIXELS(x, y, c) pixel(x, y, c); pixel(x + 1, y, c); pixel(x + 2, y, c); pixel(x + 3, y, c);

// One cell of flush_row(): send it if it changed.
#define FLUSH_CELL(i) \\
    c = row[(i)]; \\
    if (seen[(i)] != c) { \\
        seen[(i)] = c; \\
        FOUR_PIXELS((i) * CELL, y, c) \\
        FOUR_PIXELS((i) * CELL, y1, c) \\
        FOUR_PIXELS((i) * CELL, y2, c) \\
        FOUR_PIXELS((i) * CELL, y3, c) \\
    }

// Show \`row\` as row y of the grid, sending only the cells that are not already on the screen.
void flush_row(unsigned y) {
    unsigned *seen = shown + y * GRID;
    unsigned c, y1, y2, y3;
    y *= CELL;
    y1 = y + 1;
    y2 = y + 2;
    y3 = y + 3;
    TIMES_64(FLUSH_CELL)
}

// After drawing outside the grid, nothing is known about what the cells show.
void forget_screen() {
    unsigned *cell;
    for (cell = shown; cell < shown + GRID * GRID; cell++) *cell = UNKNOWN;
}

// Make the whole screen black, drawing only what is not black already.
void clear_screen() {
    unsigned x, y;
    for (x = 0; x < GRID; x++) row[x] = 0;
    for (y = 0; y < GRID; y++) flush_row(y);
}

// ---- Frames ---------------------------------------------------------------------------------

unsigned frames;                // frames drawn since the start, shown on output port 0

// Finish a frame, then wait \`wait\` lots of 1.37 ms so the part runs at an even speed.
void end_frame(unsigned wait) {
    out(0, ++frames);
    while (wait--) stall(0xFFFF);
}

// ---- 1. Starfield -----------------------------------------------------------------------------

#define STARS 96
#define NOWHERE 0xFFFF
#define TITLE_Y 76
#define TITLE_SCALE 6
#define SUBTITLE_Y 136
#define SUBTITLE_SCALE 2

int star_x[STARS], star_y[STARS];       // position across the field of view, -32768..32767
unsigned star_z[STARS];                 // distance, 16..255
unsigned star_at[STARS];                // where it was drawn: y << 8 | x, or NOWHERE
unsigned star_big[STARS];               // drawn 2 x 2 pixels
unsigned perspective[256];              // 4096 / z: how far from the centre a star at z is

void make_perspective() {
    unsigned z;
    for (z = 1; z < 256; z++) perspective[z] = 4096 / z;
}

void new_star(unsigned i, unsigned z) {
    star_x[i] = next_random();
    star_y[i] = next_random();
    star_z[i] = z;
}

// The title is drawn once; stars are not drawn over it.
int over_title(unsigned x, unsigned y) {
    if (x < 18 || x > 238) return 0;
    if (y >= TITLE_Y - 2 && y < TITLE_Y + GLYPH_H * TITLE_SCALE + 1) return 1;
    return y >= SUBTITLE_Y - 2 && y < SUBTITLE_Y + GLYPH_H * SUBTITLE_SCALE + 1;
}

void erase_star(unsigned i) {
    unsigned x, y, at = star_at[i];
    if (at == NOWHERE) return;
    x = at & 255;
    y = at >> 8;
    pixel(x, y, 0);
    if (star_big[i]) {
        pixel(x + 1, y, 0);
        pixel(x, y + 1, 0);
        pixel(x + 1, y + 1, 0);
    }
}

void move_star(unsigned i, unsigned speed) {
    unsigned x, y, z, color;
    erase_star(i);
    star_at[i] = NOWHERE;
    z = star_z[i];
    if (z < speed + 16) {           // flown past: a new one far away
        new_star(i, 255);
        return;
    }
    z -= speed;
    star_z[i] = z;
    x = 128 + mulhi(star_x[i], perspective[z]);
    y = 128 + mulhi(star_y[i], perspective[z]);
    if (x > 254 || y > 254) {       // out of sight: a new one far away
        new_star(i, 255);
        return;
    }
    if (over_title(x, y)) return;
    // nearer is brighter and bigger
    if (z < 64) color = 7;
    else if (z < 112) color = 6;
    else if (z < 176) color = 5;
    else color = 1;
    star_at[i] = y << 8 | x;
    star_big[i] = z < 48;
    pixel(x, y, color);
    if (star_big[i]) {
        pixel(x + 1, y, color);
        pixel(x, y + 1, color);
        pixel(x + 1, y + 1, color);
    }
}

void starfield(unsigned length) {
    unsigned t, i;
    out(1, STARFIELD);
    clear_screen();
    draw_text(22, TITLE_Y, "ILF-16", TITLE_SCALE, 12);
    draw_text(20, SUBTITLE_Y, "16 BITS AT 48 MHZ", SUBTITLE_SCALE, 6);
    for (i = 0; i < STARS; i++) {
        new_star(i, 16 + (next_random() & 255) % 240);
        star_at[i] = NOWHERE;
    }
    for (t = 0; t < length; t++) {
        // speed up and slow down
        for (i = 0; i < STARS; i++) move_star(i, 2 + (wave[t & 255] >> 5));
        end_frame(12);
    }
    for (i = 0; i < STARS; i++) erase_star(i);
    forget_screen();
}

// ---- 2. Plasma --------------------------------------------------------------------------------

unsigned plasma_colors[16] = {1, 2, 13, 14, 8, 9, 10, 7, 10, 9, 8, 14, 13, 2, 1, 0};
unsigned dark_plasma_colors[16] = {0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 1, 1, 2, 2, 1, 1};
unsigned plasma_x[GRID];        // the part of the sum that depends only on x, for this frame

void plasma_setup(unsigned t) {
    unsigned x;
    for (x = 0; x < GRID; x++)
        plasma_x[x] = wave[(x * 5 + t * 3) & 255] + wave[(x * 2 - t * 2 + 64) & 255];
}

// Four sine waves: across, down, along a diagonal and one more down, moving at different speeds.
void plasma_row(unsigned y, unsigned t, unsigned *colors) {
    unsigned x, sum, diagonal, shift;
    sum = wave[(y * 4 + t * 2) & 255] + wave[(y * 3 - t * 3) & 255];
    diagonal = y * 3 + t * 4;
    shift = t >> 1;                 // colour cycling
    for (x = 0; x < GRID; x++, diagonal += 3)
        row[x] = colors[(((plasma_x[x] + sum + wave[diagonal & 255]) >> 5) + shift) & 15];
}

void plasma(unsigned length) {
    unsigned t, y;
    out(1, PLASMA);
    for (t = 0; t < length; t++) {
        plasma_setup(t);
        for (y = 0; y < GRID; y++) {
            plasma_row(y, t, plasma_colors);
            flush_row(y);
        }
        end_frame(9);
    }
}

// ---- 3. Tunnel --------------------------------------------------------------------------------

#define HALF (GRID / 2)

// The tunnel and the rotozoomer each need a table of 1024 words, and there is not enough RAM
// for both, so they share this one: each part makes its own table when it starts.
unsigned part_table[1024];

// The tunnel's table: for each cell of the bottom right quarter of the grid, depth << 8 | angle.
// Angles are 256 to a turn (this quarter has 0..64); depth is 65535 / distance from the centre,
// at most 255. The other three quarters are mirror images.
#define tunnel part_table
unsigned tunnel_colors[8] = {0, 0, 1, 2, 2, 13, 12, 7};    // by shade, then checker

// atan(2^-i) in 1024ths of a turn
unsigned cordic_steps[8] = {128, 76, 40, 20, 10, 5, 3, 1};
int cordic_length;

// CORDIC: turn (x, y) round to the x axis in shrinking steps, adding up the angles turned.
// Returns the angle of (x, y) in 1024ths of a turn and leaves its length * 1.647 in cordic_length.
unsigned vector_angle(int x, int y) {
    unsigned i, angle = 0;
    int t;
    for (i = 0; i < 8; i++) {
        if (y > 0) {
            t = x + (y >> i);
            y -= x >> i;
            angle += cordic_steps[i];
        } else {
            t = x - (y >> i);
            y += x >> i;
            angle -= cordic_steps[i];
        }
        x = t;
    }
    cordic_length = x;
    return angle;
}

void make_tunnel() {
    unsigned x, y, angle, depth;
    for (y = 0; y < HALF; y++)
        for (x = 0; x < HALF; x++) {
            // the centre of the cell, in 16ths of a cell
            angle = vector_angle(x * 16 + 8, y * 16 + 8) >> 2;
            depth = 65535 / (unsigned)cordic_length;
            if (depth > 255) depth = 255;
            tunnel[y * HALF + x] = depth << 8 | angle;
        }
}

// The colour of the tunnel wall at an angle and depth: a checker, darker further in.
unsigned tunnel_color(unsigned angle, unsigned depth, unsigned travel) {
    unsigned shade;
    if (depth >= 200) shade = 0;
    else if (depth >= 140) shade = 1;
    else if (depth >= 90) shade = 2;
    else shade = 3;
    return tunnel_colors[shade * 2 + (((angle >> 4) ^ ((depth + travel) >> 4)) & 1)];
}

void tunnel_row(unsigned y, unsigned spin, unsigned travel) {
    unsigned *entry;
    unsigned q, angle, depth, top = y < HALF;
    entry = tunnel + (top ? HALF - 1 - y : y - HALF) * HALF;
    for (q = 0; q < HALF; q++, entry++) {
        angle = *entry & 255;
        depth = *entry >> 8;
        // left half, mirrored across; right half as it is. The top half is mirrored down.
        row[HALF - 1 - q] = tunnel_color((top ? 128 + angle : 128 - angle) + spin, depth, travel);
        row[HALF + q] = tunnel_color((top ? 256 - angle : angle) + spin, depth, travel);
    }
}

void tunnel_part(unsigned length) {
    unsigned t, y, spin;
    out(1, TUNNEL);
    make_tunnel();
    for (t = 0; t < length; t++) {
        // turn one way and then the other
        spin = wave[(t * 2) & 255] >> 1;
        for (y = 0; y < GRID; y++) {
            tunnel_row(y, spin, t * 3);
            flush_row(y);
        }
        end_frame(7);
    }
}

// ---- 4. Interference --------------------------------------------------------------------------

// Rings around two points that wander about: a cell is one colour or the other as it is in an
// even or odd ring of each, which makes the moire pattern where the rings cross. The rings are
// steps of the distance squared, so they get thinner further out.
unsigned interference_colors[4][2] = {{1, 12}, {2, 14}, {3, 11}, {0, 6}};
unsigned square_a[GRID], square_b[GRID];    // (x - centre x) squared, for each centre

void interference(unsigned length) {
    unsigned t, x, y, ay, by, ring_a, ring_b;
    unsigned *colors;
    int d;
    out(1, INTERFERENCE);
    for (t = 0; t < length; t++) {
        colors = interference_colors[(t >> 7) & 3];
        // the centres go round two different Lissajous curves
        for (x = 0; x < GRID; x++) {
            d = x - 8 - (wave[(t * 2) & 255] * 48 >> 8);
            square_a[x] = d * d;
            d = x - 8 - (wave[(t * 3 + 100) & 255] * 48 >> 8);
            square_b[x] = d * d;
        }
        ay = 8 + (wave[(t * 3 + 64) & 255] * 48 >> 8);
        by = 8 + (wave[(t * 5) & 255] * 48 >> 8);
        for (y = 0; y < GRID; y++) {
            ring_a = (y - ay) * (y - ay);
            ring_b = (y - by) * (y - by);
            for (x = 0; x < GRID; x++)
                row[x] = colors[((square_a[x] + ring_a) >> 8 ^ (square_b[x] + ring_b) >> 8) & 1];
            flush_row(y);
        }
        end_frame(10);
    }
}

// ---- 5. Rotozoomer ------------------------------------------------------------------------------

#define TEXTURE 32              // the texture is 32 x 32 texels, in part_table
#define texture part_table

// A checkerboard, a ring and "16" in the middle
void make_texture() {
    unsigned x, y, r, bits;
    unsigned *glyph;
    int dx, dy;
    for (y = 0; y < TEXTURE; y++)
        for (x = 0; x < TEXTURE; x++) {
            dx = x - 16;
            dy = y - 16;
            r = dx * dx + dy * dy;
            if (r < 13 * 13) texture[y * TEXTURE + x] = 1;
            else if (r < 15 * 15) texture[y * TEXTURE + x] = 12;
            else texture[y * TEXTURE + x] = (x ^ y) & 8 ? 2 : 0;
        }
    // "16", each font pixel 2 x 2 texels
    for (r = 0; r < GLYPH_H * 2; r++) {
        glyph = font[27];
        bits = glyph[r >> 1] << 6 | font[32][r >> 1];   // "1" then a gap then "6"
        for (x = 0; x < 11 * 2; x++)
            if (bits >> (10 - (x >> 1)) & 1) texture[(9 + r) * TEXTURE + 5 + x] = r < 7 ? 10 : 9;
    }
}

// Steps across the texture du and dv texels (in 256ths) a cell, and down it -dv and du a row
void rotozoomer(unsigned length) {
    unsigned t, x, y, u, v, u_row, v_row, du, dv, zoom, angle;
    out(1, ROTOZOOMER);
    make_texture();
    for (t = 0; t < length; t++) {
        angle = t & 255;
        zoom = 120 + wave[(t * 3) & 255];       // 256 = a texel per cell
        du = mulhi(sine[(angle + 64) & 255], zoom) << 1;
        dv = mulhi(sine[angle], zoom) << 1;
        // the middle of the screen drifts across the texture; start from the top left corner
        u_row = (t << 6) - HALF * du + HALF * dv;
        v_row = (t << 5) - HALF * dv - HALF * du;
        for (y = 0; y < GRID; y++) {
            u = u_row;
            v = v_row;
            for (x = 0; x < GRID; x++) {
                row[x] = texture[(v >> 8 & (TEXTURE - 1)) * TEXTURE + (u >> 8 & (TEXTURE - 1))];
                u += du;
                v += dv;
            }
            flush_row(y);
            u_row -= dv;
            v_row += du;
        }
        end_frame(12);
    }
}

// ---- 6. Dot torus ----------------------------------------------------------------------------

#define RING_POINTS 32          // points round the ring
#define TUBE_POINTS 16          // points round the tube
#define TORUS_POINTS (RING_POINTS * TUBE_POINTS)
#define RING_RADIUS 8192        // 64 pixels, in 128ths of a pixel
#define TUBE_RADIUS 3584        // 28 pixels

// Where each point was drawn (y << 8 | x, or NOWHERE), to erase it. The torus draws pixels, not
// cells, so it borrows \`shown\`, which is forgotten at the end of the part anyway.
#define torus_at shown

int turn_sin_a, turn_cos_a, turn_sin_b, turn_cos_b;

// Move point n: erase it where it was, turn it about the vertical axis and then the horizontal
// one, and draw it in perspective, nearer points brighter. Coordinates are in 128ths of a pixel.
// Erasing each point just before drawing it again (rather than all of them first) means the
// torus is never half drawn on the screen.
void move_point(unsigned n, int x, int y, int z) {
    int t, depth;
    unsigned sx, sy, scale, color;
    sx = torus_at[n];
    if (sx != NOWHERE) pixel(sx & 255, sx >> 8, 0);
    t = (mulhi(x, turn_cos_a) + mulhi(z, turn_sin_a)) << 1;
    z = (mulhi(z, turn_cos_a) - mulhi(x, turn_sin_a)) << 1;
    x = t;
    t = (mulhi(y, turn_cos_b) - mulhi(z, turn_sin_b)) << 1;
    z = (mulhi(y, turn_sin_b) + mulhi(z, turn_cos_b)) << 1;
    depth = (z >> 7) + 160;                 // pixels from the eye
    scale = perspective[depth] * 20;        // 160 / depth, as a fraction of 65536 (times 128)
    sx = 128 + mulhi(x, scale);
    sy = 128 + mulhi(t, scale);
    if (depth < 125) color = 7;
    else if (depth < 155) color = 6;
    else if (depth < 185) color = 12;
    else color = 13;
    pixel(sx, sy, color);
    torus_at[n] = sy << 8 | sx;
}

void torus(unsigned length) {
    unsigned t, n, ring, tube;
    int middle;
    out(1, TORUS);
    clear_screen();
    for (n = 0; n < TORUS_POINTS; n++) torus_at[n] = NOWHERE;
    for (t = 0; t < length; t++) {
        turn_sin_a = sine[(t * 2) & 255];
        turn_cos_a = sine[(t * 2 + 64) & 255];
        turn_sin_b = sine[(t * 3) & 255];
        turn_cos_b = sine[(t * 3 + 64) & 255];
        n = 0;
        for (ring = 0; ring < 256; ring += 256 / RING_POINTS)
            for (tube = 0; tube < 256; tube += 256 / TUBE_POINTS) {
                // the tube winds round as the torus turns, so the points seem to flow
                middle = RING_RADIUS + (mulhi(TUBE_RADIUS, sine[(tube + 64 + t) & 255]) << 1);
                move_point(n++, mulhi(middle, sine[(ring + 64) & 255]) << 1,
                           mulhi(TUBE_RADIUS, sine[(tube + t) & 255]) << 1,
                           mulhi(middle, sine[ring]) << 1);
            }
        end_frame(14);
    }
    forget_screen();
}

// ---- 7. Solid: a flat-shaded icosahedron in front of copper bars ------------------------------

#define VERTICES 12
#define FACES 20

// The corners: every arrangement of (0, +-a, +-b) with a : b the golden ratio, 24 cells from
// the centre (in 256ths of a cell)
int ico_corners[VERTICES][3] = {
    {0, 3230, 5226}, {0, 3230, -5226}, {0, -3230, 5226}, {0, -3230, -5226},
    {3230, 5226, 0}, {3230, -5226, 0}, {-3230, 5226, 0}, {-3230, -5226, 0},
    {5226, 0, 3230}, {5226, 0, -3230}, {-5226, 0, 3230}, {-5226, 0, -3230}
};
unsigned ico_faces[FACES][3] = {
    {0, 2, 8}, {0, 2, 10}, {0, 4, 6}, {0, 4, 8}, {0, 6, 10}, {1, 3, 9}, {1, 3, 11},
    {1, 4, 6}, {1, 4, 9}, {1, 6, 11}, {2, 5, 7}, {2, 5, 8}, {2, 7, 10}, {3, 5, 7},
    {3, 5, 9}, {3, 7, 11}, {4, 8, 9}, {5, 8, 9}, {6, 10, 11}, {7, 10, 11}
};
unsigned face_colors[8] = {1, 1, 5, 13, 12, 12, 6, 7};    // from facing away from the light to facing it

struct point { int x, y, z; };
struct point turned[VERTICES];

// A triangle on the grid, as rows: from \`top\` to \`bottom\` (not included), with its corner in the
// middle row \`middle\`. Its left and right edges are worked out a row at a time from where they
// start and how much x changes a row (x in 256ths of a cell).
struct triangle {
    int top, middle, bottom;
    int x_top, x_middle;
    int slope_long, slope_upper, slope_lower;
    unsigned color;
};
struct triangle triangles[FACES];
unsigned triangle_count;

int bar_colors[3][7] = {
    {2, 8, 14, 15, 14, 8, 2},
    {3, 3, 11, 7, 11, 3, 3},
    {1, 12, 12, 7, 12, 12, 1}
};
unsigned backdrop[GRID];        // the colour of every row behind the solid

void copper_bars(unsigned t) {
    unsigned y, bar, i, middle;
    for (y = 0; y < GRID; y++) backdrop[y] = y < 40 ? 0 : (y < 52 ? 1 : 5);
    for (bar = 0; bar < 3; bar++) {
        middle = (wave[(t * 3 + bar * 85) & 255] * 54 >> 8) + 3;
        for (i = 0; i < 7; i++) backdrop[middle - 3 + i] = bar_colors[bar][i];
    }
}

// Turn the corners about the vertical axis and then the horizontal one (sines in Q15)
void turn_corners(int sin_a, int cos_a, int sin_b, int cos_b) {
    unsigned i;
    int x, y, z, t;
    for (i = 0; i < VERTICES; i++) {
        x = ico_corners[i][0];
        y = ico_corners[i][1];
        z = ico_corners[i][2];
        t = (mulhi(x, cos_a) + mulhi(z, sin_a)) << 1;
        z = (mulhi(z, cos_a) - mulhi(x, sin_a)) << 1;
        x = t;
        t = (mulhi(y, cos_b) - mulhi(z, sin_b)) << 1;
        z = (mulhi(y, sin_b) + mulhi(z, cos_b)) << 1;
        turned[i].x = x + HALF * 256;
        turned[i].y = t + HALF * 256;
        turned[i].z = z;
    }
}

// How much x changes a row along an edge \`rows\` rows high
int slope(int dx, int rows) {
    return rows > 0 ? dx / rows : 0;
}

void add_triangle(struct point *a, struct point *b, struct point *c, unsigned color) {
    struct point *swap;
    struct triangle *tri;
    // sort the corners from top to bottom
    if (b->y < a->y) { swap = a; a = b; b = swap; }
    if (c->y < b->y) { swap = b; b = c; c = swap; }
    if (b->y < a->y) { swap = a; a = b; b = swap; }
    tri = triangles + triangle_count;
    tri->top = (a->y + 128) >> 8;
    tri->middle = (b->y + 128) >> 8;
    tri->bottom = (c->y + 128) >> 8;
    if (tri->top == tri->bottom) return;          // no rows at all
    tri->x_top = a->x;
    tri->x_middle = b->x;
    tri->slope_long = slope(c->x - a->x, tri->bottom - tri->top);
    tri->slope_upper = slope(b->x - a->x, tri->middle - tri->top);
    tri->slope_lower = slope(c->x - b->x, tri->bottom - tri->middle);
    tri->color = color;
    triangle_count++;
}

// The faces turned towards the viewer, lit from the top left
void place_faces() {
    unsigned i, level;
    int x, y, z, light;
    struct point *a, *b, *c;
    triangle_count = 0;
    for (i = 0; i < FACES; i++) {
        a = turned + ico_faces[i][0];
        b = turned + ico_faces[i][1];
        c = turned + ico_faces[i][2];
        // the centre of a face points straight out of it
        z = a->z + b->z + c->z;
        if (z >= 0) continue;                       // facing away
        x = a->x + b->x + c->x - 3 * HALF * 256;
        y = a->y + b->y + c->y - 3 * HALF * 256;
        light = (mulhi(x, -13377) + mulhi(y, -13377) + mulhi(z, -26755)) << 1;
        level = light > 0 ? light >> 11 : 0;
        if (level > 7) level = 7;
        add_triangle(a, b, c, face_colors[level]);
    }
}

void solid_row(unsigned y) {
    struct triangle *tri;
    unsigned i, c;
    int xa, xb, from, to, x;
    c = backdrop[y];
    for (x = 0; x < GRID; x++) row[x] = c;
    for (i = 0, tri = triangles; i < triangle_count; i++, tri++) {
        if ((int)y < tri->top || (int)y >= tri->bottom) continue;
        xa = tri->x_top + (y - tri->top) * tri->slope_long;
        if ((int)y < tri->middle) xb = tri->x_top + (y - tri->top) * tri->slope_upper;
        else xb = tri->x_middle + (y - tri->middle) * tri->slope_lower;
        if (xa > xb) { x = xa; xa = xb; xb = x; }
        from = (xa + 128) >> 8;
        to = (xb + 128) >> 8;
        for (x = from; x < to; x++) row[x] = tri->color;
    }
}

void solid(unsigned length) {
    unsigned t, y, a, b;
    out(1, SOLID);
    for (t = 0; t < length; t++) {
        a = (t * 3) & 255;
        b = (t * 2) & 255;
        turn_corners(sine[a], sine[(a + 64) & 255], sine[b], sine[(b + 64) & 255]);
        place_faces();
        copper_bars(t);
        for (y = 0; y < GRID; y++) {
            solid_row(y);
            flush_row(y);
        }
        end_frame(12);
    }
}

// ---- 8. Scroller -----------------------------------------------------------------------------

#define LETTER 12               // cells from one letter to the next: 5 font pixels of 2 cells and a gap

char message[] =
    "      HELLO FROM THE ILF-16!   ALL OF THIS IS C, ON A 16-BIT CPU AT 48 MHZ."
    "   AND ROUND WE GO AGAIN...      ";
unsigned message_length;

unsigned text_bits[GRID];       // the column of font pixels in each column of the grid, bit 0 at the top
unsigned text_top[GRID];        // the row the letters start at in each column
unsigned text_colors[GLYPH_H * 2] = {10, 10, 10, 7, 7, 7, 7, 15, 15, 9, 9, 9, 8, 8};

// The pixels of one column of a glyph, the top one in bit 0
unsigned glyph_column(unsigned glyph, unsigned column) {
    unsigned r, bits = 0;
    for (r = 0; r < GLYPH_H; r++)
        if (font[glyph][r] >> (GLYPH_W - 1 - column) & 1) bits |= 1 << r;
    return bits;
}

void text_setup(unsigned t) {
    unsigned x, at, column;
    for (x = 0; x < GRID; x++) {
        at = t + x;                             // cells from the start of the message
        column = at % LETTER >> 1;
        text_bits[x] = column < GLYPH_W ? glyph_column(glyph_of(message[at / LETTER % message_length]), column) : 0;
        text_top[x] = 14 + (wave[(x * 2 + t * 3) & 255] * 24 >> 8);
    }
}

// Put the letters over the row
void text_row(unsigned y) {
    unsigned x, r;
    for (x = 0; x < GRID; x++) {
        r = y - text_top[x];                    // very large when above the letters
        if (r < GLYPH_H * 2 && text_bits[x] >> (r >> 1) & 1) row[x] = text_colors[r];
    }
}

void scroller() {
    unsigned t, y, length;
    out(1, SCROLLER);
    length = message_length * LETTER;
    for (t = 0; t < length; t++) {
        plasma_setup(t);
        text_setup(t);
        for (y = 0; y < GRID; y++) {
            plasma_row(y, t, dark_plasma_colors);
            text_row(y);
            flush_row(y);
        }
        end_frame(9);
    }
}

// ---------------------------------------------------------------------------------------------

int main() {
    make_wave();
    make_perspective();
    for (message_length = 0; message[message_length]; message_length++);
    forget_screen();
    for (;;) {
        starfield(300);
        plasma(300);
        tunnel_part(300);
        interference(300);
        rotozoomer(300);
        torus(300);
        solid(300);
        scroller();
    }
}
`;export{e as default};
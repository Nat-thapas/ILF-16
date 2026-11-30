var e=`// Gem Cavern: a platform game over four levels.
//
// Input port 0: game controller. D-pad 1 left and right to walk, A (or up) to jump, and A to
// start. Run at Real time speed.
//
// Collect every gem in a level to open the door, then go through it. Jump on a slime to squash
// it; touching one any other way, landing on spikes or falling down a pit loses a life. There
// are three lives.
//
// Output ports: 0 counts frames, 1 is the level (0 on the title screen), 2 the lives left and
// 3 the gems left.
//
// The screen is a status line 16 pixels high above a map of 16 x 15 tiles, each 16 x 16
// pixels. Tiles and sprites are kept four pixels to a word, one hexadecimal digit per pixel,
// so 0x4445 is three pixels of colour 4 and one of colour 5 (and the pictures can be read in
// the source). The ILF-GFX cannot be read back, so when a sprite moves, the rectangle covering
// where it was and where it is now is drawn again from the map and the sprites: nothing is
// ever erased first, so nothing flickers.

#define TILE 16                 // pixels across and down a tile or a sprite
#define COLS 16                 // tiles across the map
#define ROWS 15                 // tiles down the map
#define TOP 16                  // screen y of the top of the map: above it is the status line
#define LEVELS 4

// Positions and speeds are in 16ths of a pixel
#define RUN_SPEED 24            // 1.5 pixels a frame
#define JUMP_SPEED 80           // straight up: high enough for two tiles
#define BOUNCE_SPEED 56         // after squashing a slime
#define GRAVITY 5
#define MAX_FALL 96
#define SLIME_SPEED 8

// The game controller on input port 0
#define PAD_UP 0x0001
#define PAD_LEFT 0x0004
#define PAD_RIGHT 0x0008
#define BUTTON_A 0x1000

// ---- Tiles ----------------------------------------------------------------------------------

enum tile { SKY, BRICK, GRASS, SPIKES, GEM, DOOR, OPEN_DOOR, TILE_COUNT };

unsigned tiles[TILE_COUNT][TILE][4] = {
    {   // sky
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111}
    },
    {   // brick
        {0x9999, 0x9995, 0x9999, 0x9995}, {0x4444, 0x4445, 0x4444, 0x4445},
        {0x4444, 0x4445, 0x4444, 0x4445}, {0x4444, 0x4445, 0x4444, 0x4445},
        {0x4444, 0x4445, 0x4444, 0x4445}, {0x4444, 0x4445, 0x4444, 0x4445},
        {0x4444, 0x4445, 0x4444, 0x4445}, {0x5555, 0x5555, 0x5555, 0x5555},
        {0x9995, 0x9999, 0x9995, 0x9999}, {0x4445, 0x4444, 0x4445, 0x4444},
        {0x4445, 0x4444, 0x4445, 0x4444}, {0x4445, 0x4444, 0x4445, 0x4444},
        {0x4445, 0x4444, 0x4445, 0x4444}, {0x4445, 0x4444, 0x4445, 0x4444},
        {0x4445, 0x4444, 0x4445, 0x4444}, {0x5555, 0x5555, 0x5555, 0x5555}
    },
    {   // grass on earth
        {0xBBBB, 0xBBBB, 0xBBBB, 0xBBBB}, {0xB3BB, 0x3BBB, 0x3BB3, 0xBB3B},
        {0x3333, 0x3333, 0x3333, 0x3333}, {0x4444, 0x4444, 0x4444, 0x4444},
        {0x4449, 0x4444, 0x4444, 0x9444}, {0x4444, 0x4444, 0x4944, 0x4444},
        {0x4444, 0x9444, 0x4444, 0x4444}, {0x4444, 0x4444, 0x4444, 0x4494},
        {0x4944, 0x4444, 0x4444, 0x4444}, {0x4444, 0x4444, 0x9444, 0x4444},
        {0x4444, 0x4494, 0x4444, 0x4444}, {0x4444, 0x4444, 0x4444, 0x9444},
        {0x9444, 0x4444, 0x4494, 0x4444}, {0x4444, 0x4444, 0x4444, 0x4444},
        {0x4444, 0x9444, 0x4444, 0x4494}, {0x5555, 0x5555, 0x5555, 0x5555}
    },
    {   // spikes
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1711, 0x1711, 0x1711, 0x1711}, {0x1711, 0x1711, 0x1711, 0x1711},
        {0x1761, 0x1761, 0x1761, 0x1761}, {0x1761, 0x1761, 0x1761, 0x1761},
        {0x7661, 0x7661, 0x7661, 0x7661}, {0x7661, 0x7661, 0x7661, 0x7661},
        {0x7666, 0x7666, 0x7666, 0x7666}, {0x7666, 0x7666, 0x7666, 0x7666},
        {0x5555, 0x5555, 0x5555, 0x5555}, {0x5555, 0x5555, 0x5555, 0x5555}
    },
    {   // gem
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x111C, 0xC111, 0x1111},
        {0x1111, 0x11C7, 0xCC11, 0x1111}, {0x1111, 0x1C77, 0xCCC1, 0x1111},
        {0x1111, 0xCC7C, 0xCCCC, 0x1111}, {0x111C, 0xC7CC, 0xCCCC, 0xC111},
        {0x111C, 0xCCCC, 0xCCCC, 0xC111}, {0x1111, 0xCCCC, 0xCCCD, 0x1111},
        {0x1111, 0x1CCC, 0xCCD1, 0x1111}, {0x1111, 0x11CC, 0xCD11, 0x1111},
        {0x1111, 0x111C, 0xD111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111},
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1111, 0x1111, 0x1111}
    },
    {   // door, shut
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1555, 0x5551, 0x1111},
        {0x1115, 0x5444, 0x4445, 0x5111}, {0x1154, 0x4444, 0x4444, 0x4511},
        {0x1154, 0x4449, 0x4444, 0x4511}, {0x1154, 0x4449, 0x4444, 0x4511},
        {0x1154, 0x4449, 0x4444, 0x4511}, {0x1154, 0x4449, 0x4444, 0x4511},
        {0x1154, 0x4449, 0x4444, 0x4511}, {0x1154, 0x4449, 0x44A4, 0x4511},
        {0x1154, 0x4449, 0x4444, 0x4511}, {0x1154, 0x4449, 0x4444, 0x4511},
        {0x1154, 0x4449, 0x4444, 0x4511}, {0x1154, 0x4449, 0x4444, 0x4511},
        {0x1154, 0x4449, 0x4444, 0x4511}, {0x1155, 0x5555, 0x5555, 0x5511}
    },
    {   // door, open
        {0x1111, 0x1111, 0x1111, 0x1111}, {0x1111, 0x1555, 0x5551, 0x1111},
        {0x1115, 0x5000, 0x0005, 0x5111}, {0x1150, 0x0000, 0x0000, 0x0511},
        {0x1150, 0x0000, 0x0000, 0x0511}, {0x1150, 0x0000, 0x0000, 0x0511},
        {0x1150, 0x0000, 0x0000, 0x0511}, {0x1150, 0x0000, 0x0000, 0x0511},
        {0x1150, 0x0000, 0x0000, 0x0511}, {0x1150, 0x0000, 0x0000, 0x0511},
        {0x1150, 0x0000, 0x0000, 0x0511}, {0x1150, 0x0000, 0x0000, 0x0511},
        {0x1150, 0x0000, 0x0000, 0x0511}, {0x1150, 0x0000, 0x0000, 0x0511},
        {0x1150, 0x0000, 0x0000, 0x0511}, {0x1155, 0x5555, 0x5555, 0x5511}
    }
};

int is_solid(unsigned tile) {
    return tile == BRICK || tile == GRASS;
}

// ---- Sprites: colour 0 is see-through -------------------------------------------------------

enum image { PLAYER_STAND, PLAYER_WALK, SLIME_UP, SLIME_DOWN, IMAGE_COUNT };

unsigned images[IMAGE_COUNT][TILE][4] = {
    {   // player, standing
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0444, 0x4400, 0x0000},
        {0x0000, 0x4444, 0x4444, 0x0000}, {0x0000, 0x44FF, 0xFFF0, 0x0000},
        {0x0000, 0x4FFF, 0x5FF0, 0x0000}, {0x0000, 0x0FFF, 0xFFFF, 0x0000},
        {0x0000, 0x00FF, 0xFF00, 0x0000}, {0x0000, 0x0888, 0x8880, 0x0000},
        {0x0000, 0x8888, 0x888F, 0x0000}, {0x000F, 0x8888, 0x8880, 0x0000},
        {0x0000, 0x0888, 0x8880, 0x0000}, {0x0000, 0x0CCC, 0xCCC0, 0x0000},
        {0x0000, 0x0CC0, 0x0CC0, 0x0000}, {0x0000, 0x0CC0, 0x0CC0, 0x0000},
        {0x0000, 0x0440, 0x0440, 0x0000}, {0x0000, 0x4440, 0x4440, 0x0000}
    },
    {   // player, walking
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0444, 0x4400, 0x0000},
        {0x0000, 0x4444, 0x4444, 0x0000}, {0x0000, 0x44FF, 0xFFF0, 0x0000},
        {0x0000, 0x4FFF, 0x5FF0, 0x0000}, {0x0000, 0x0FFF, 0xFFFF, 0x0000},
        {0x0000, 0x00FF, 0xFF00, 0x0000}, {0x0000, 0x0888, 0x8880, 0x0000},
        {0x0000, 0x8888, 0x888F, 0x0000}, {0x000F, 0x8888, 0x8880, 0x0000},
        {0x0000, 0x0888, 0x8880, 0x0000}, {0x0000, 0x0CCC, 0xCCC0, 0x0000},
        {0x0000, 0xCC00, 0x00CC, 0x0000}, {0x000C, 0xC000, 0x000C, 0xC000},
        {0x0004, 0x4000, 0x0004, 0x4000}, {0x0044, 0x4000, 0x0004, 0x4400}
    },
    {   // slime, stretched up
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0033, 0x3300, 0x0000},
        {0x0000, 0x03BB, 0xBB30, 0x0000}, {0x0000, 0x3BBB, 0xBBB3, 0x0000},
        {0x0003, 0xB75B, 0xB75B, 0x3000}, {0x003B, 0xBBBB, 0xBBBB, 0xB300},
        {0x03BB, 0xBBBB, 0xBBBB, 0xBB30}, {0x03BB, 0xBBBB, 0xBBBB, 0xBB30},
        {0x3BBB, 0xBBBB, 0xBBBB, 0xBBB3}, {0x3333, 0x3333, 0x3333, 0x3333}
    },
    {   // slime, squashed down
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0000, 0x0000, 0x0000}, {0x0000, 0x0000, 0x0000, 0x0000},
        {0x0000, 0x0333, 0x3330, 0x0000}, {0x0003, 0xBBBB, 0xBBBB, 0x3000},
        {0x003B, 0xBBBB, 0xBBBB, 0xB300}, {0x03BB, 0x75BB, 0xB75B, 0xBB30},
        {0x3BBB, 0xBBBB, 0xBBBB, 0xBBB3}, {0x3BBB, 0xBBBB, 0xBBBB, 0xBBB3},
        {0x3BBB, 0xBBBB, 0xBBBB, 0xBBB3}, {0x3333, 0x3333, 0x3333, 0x3333}
    }
};

// The colour of pixel (x, y) of a tile or sprite picture
unsigned picture_pixel(unsigned *picture, unsigned x, unsigned y) {
    return picture[y * 4 + (x >> 2)] >> ((3 - (x & 3)) * 4) & 15;
}

// ---- Levels -----------------------------------------------------------------------------------

// # brick   = grass   ^ spikes   * gem   D door   P where the player starts   S a slime
char levels[LEVELS][ROWS][COLS + 1] = {
    {
        "################",
        "#..............#",
        "#..............#",
        "#.*..........*.#",
        "#====......====#",
        "#..............#",
        "#.....====.....#",
        "#........*.....#",
        "#.===......===.#",
        "#..............#",
        "#.....====.....#",
        "#..............#",
        "#..==......==..#",
        "#P......S.....D#",
        "################"
    },
    {
        "################",
        "#..............#",
        "#..............#",
        "#*.........*...#",
        "#===......====.#",
        "#..............#",
        "#....====......#",
        "#.............*#",
        "#.===......====#",
        "#..............#",
        "#.....====.....#",
        "#............*.#",
        "#.===..........#",
        "#P.....^^..S..D#",
        "################"
    },
    {
        "################",
        "#..............#",
        "#..............#",
        "#......**......#",
        "#.....====.....#",
        "#..............#",
        "#.===......===.#",
        "#..............#",
        "#....======....#",
        "#*............*#",
        "#===........===#",
        "#..............#",
        "#....======....#",
        "#P.....S....S.D#",
        "####..####..####"
    },
    {
        "################",
        "#..............#",
        "#..............#",
        "#*............*#",
        "#====......====#",
        "#.......S*.....#",
        "#.....====.....#",
        "#..^........^..#",
        "#.====....====.#",
        "#......S.......#",
        "#.....====.....#",
        "#...........*..#",
        "#..====..====..#",
        "#P.....^^.....D#",
        "################"
    }
};

unsigned map[ROWS][COLS];       // the tiles of the level being played

// The tile at pixel (x, y) of the map. Off the sides is brick; below the bottom is a pit.
unsigned tile_at(int x, int y) {
    if (x < 0 || x >= COLS * TILE) return BRICK;
    if (y < 0) return SKY;
    if (y >= ROWS * TILE) return SKY;
    return map[y >> 4][x >> 4];
}

int solid_at(int x, int y) {
    return is_solid(tile_at(x, y));
}

// ---- Font: 5 x 7 pixels, a word per row, the leftmost pixel in bit 4 ---------------------------

#define GLYPH_W 5
#define GLYPH_H 7

unsigned font[39][GLYPH_H] = {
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
    {0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000},    // space
    {0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100},    // !
    {0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000}     // -
};

unsigned glyph_of(unsigned c) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= '0' && c <= '9') return c - '0' + 26;
    if (c == '!') return 37;
    if (c == '-') return 38;
    return 36;
}

void fill(unsigned x, unsigned y, unsigned width, unsigned height, unsigned color) {
    unsigned i, j;
    for (j = 0; j < height; j++)
        for (i = 0; i < width; i++) pixel(x + i, y + j, color);
}

// Draw text on a background colour, each font pixel a square of \`scale\` pixels. Returns the x
// just after it.
unsigned draw_text(unsigned x, unsigned y, char *text, unsigned scale, unsigned color, unsigned back) {
    unsigned r, c, *glyph;
    for (; *text; text++) {
        glyph = font[glyph_of(*text)];
        for (r = 0; r < GLYPH_H; r++)
            for (c = 0; c < GLYPH_W + 1; c++)
                fill(x + c * scale, y + r * scale, scale, scale,
                     c < GLYPH_W && glyph[r] >> (GLYPH_W - 1 - c) & 1 ? color : back);
        x += (GLYPH_W + 1) * scale;
    }
    return x;
}

// One digit (0..9) at the given place
unsigned draw_digit(unsigned x, unsigned y, unsigned n, unsigned color, unsigned back) {
    char text[2];
    text[0] = '0' + n;
    text[1] = 0;
    return draw_text(x, y, text, 1, color, back);
}

// ---- Things that move -------------------------------------------------------------------------

#define MAX_SLIMES 4

struct actor {
    int x, y;                   // top left of the sprite, in 16ths of a pixel
    int vx, vy;                 // speed, in 16ths of a pixel a frame
    int on_ground;
    int alive;
    unsigned image;             // the picture it shows
    int flip;                   // facing left: the picture is drawn mirrored
    int shown_x, shown_y;       // where it is on the screen now (pixels), or shown_x < 0 if not
};

struct actor player;
struct actor slimes[MAX_SLIMES];
unsigned slime_count;

// The colour of pixel (x, y) of the screen inside the map, with any sprites on top, as the
// sprites are on the screen now.
unsigned screen_pixel(int x, int y) {
    struct actor *a;
    unsigned color, i, sx, sy, c;
    color = picture_pixel(tiles[map[(y - TOP) >> 4][x >> 4]][0], x & 15, y & 15);
    for (i = 0; i <= slime_count; i++) {
        a = i < slime_count ? slimes + i : &player;     // the player is drawn last, on top
        if (a->shown_x < 0) continue;
        sx = x - a->shown_x;                // very large when left of the sprite
        sy = y - a->shown_y;
        if (sx >= TILE || sy >= TILE) continue;
        c = picture_pixel(images[a->image][0], a->flip ? TILE - 1 - sx : sx, sy);
        if (c) color = c;
    }
    return color;
}

// Draw a rectangle of the screen again from the map and the sprites
void redraw(int left, int top, int right, int bottom) {
    int x, y;
    if (left < 0) left = 0;
    if (right > COLS * TILE - 1) right = COLS * TILE - 1;
    if (top < TOP) top = TOP;
    if (bottom > TOP + ROWS * TILE - 1) bottom = TOP + ROWS * TILE - 1;
    for (y = top; y <= bottom; y++)
        for (x = left; x <= right; x++) pixel(x, y, screen_pixel(x, y));
}

// Draw a tile of the map, without the sprites: for drawing the whole level at the start
void draw_tile(unsigned col, unsigned row) {
    unsigned *picture = tiles[map[row][col]][0];
    unsigned x, y, left = col * TILE, top = TOP + row * TILE;
    for (y = 0; y < TILE; y++)
        for (x = 0; x < TILE; x++) pixel(left + x, top + y, picture_pixel(picture, x, y));
}

// Draw a tile again with any sprites that are over it
void redraw_tile(unsigned col, unsigned row) {
    redraw(col * TILE, TOP + row * TILE, col * TILE + TILE - 1, TOP + row * TILE + TILE - 1);
}

// Show an actor where it is now: draw again the area it covered and the area it covers.
void show(struct actor *a) {
    int x = a->x >> 4, y = (a->y >> 4) + TOP;
    int old_x = a->shown_x, old_y = a->shown_y;
    if (!a->alive) {
        if (old_x < 0) return;
        a->shown_x = -1;
        redraw(old_x, old_y, old_x + TILE - 1, old_y + TILE - 1);
        return;
    }
    a->shown_x = x;
    a->shown_y = y;
    if (old_x < 0) {
        redraw(x, y, x + TILE - 1, y + TILE - 1);
        return;
    }
    redraw(x < old_x ? x : old_x, y < old_y ? y : old_y,
           (x > old_x ? x : old_x) + TILE - 1, (y > old_y ? y : old_y) + TILE - 1);
}

// Move sideways by vx, stopping against walls. The body is 10 pixels wide (x + 3 to x + 12)
// and 14 high (y + 2 to y + 15) within the 16 x 16 sprite. Returns 1 if a wall stopped it.
int move_x(struct actor *a) {
    int x, y, edge;
    a->x += a->vx;
    x = a->x >> 4;
    y = a->y >> 4;
    if (a->vx > 0) {
        edge = x + 12;
        if (!solid_at(edge, y + 2) && !solid_at(edge, y + 15)) return 0;
        a->x = ((edge & ~15) - 13) << 4;
    } else if (a->vx < 0) {
        edge = x + 3;
        if (!solid_at(edge, y + 2) && !solid_at(edge, y + 15)) return 0;
        a->x = ((edge | 15) + 1 - 3) << 4;
    } else {
        return 0;
    }
    return 1;
}

// Fall (or rise) by vy, landing on floors and bumping heads on ceilings
void move_y(struct actor *a) {
    int x = a->x >> 4, y = a->y >> 4, edge;
    // standing on something (the row of pixels just below the feet is solid): stay there
    if (a->vy >= 0 && (solid_at(x + 3, y + 16) || solid_at(x + 12, y + 16))) {
        a->y = y << 4;
        a->vy = 0;
        a->on_ground = 1;
        return;
    }
    a->vy += GRAVITY;
    if (a->vy > MAX_FALL) a->vy = MAX_FALL;
    a->y += a->vy;
    x = a->x >> 4;
    y = a->y >> 4;
    a->on_ground = 0;
    if (a->vy > 0) {
        edge = y + 15;
        if (solid_at(x + 3, edge) || solid_at(x + 12, edge)) {
            a->y = ((edge & ~15) - 16) << 4;
            a->vy = 0;
            a->on_ground = 1;
        }
    } else {
        edge = y + 2;
        if (solid_at(x + 3, edge) || solid_at(x + 12, edge)) {
            a->y = ((edge | 15) + 1 - 2) << 4;
            a->vy = 0;
        }
    }
}

void place(struct actor *a, unsigned col, unsigned row, unsigned image) {
    a->x = col * TILE << 4;
    a->y = row * TILE << 4;
    a->vx = 0;
    a->vy = 0;
    a->on_ground = 0;
    a->alive = 1;
    a->image = image;
    a->flip = 0;
    a->shown_x = -1;
}

// ---- The game -------------------------------------------------------------------------------

enum outcome { PLAYING, LOST_LIFE, CLEARED };

unsigned frames;                // frames drawn since the start, on output port 0
unsigned level;                 // 1 to LEVELS
unsigned lives;
unsigned gems_left;

#define FRAME_WAIT 11            // lots of 1.37 ms: with the game's own work, about 50 frames a second

void end_frame() {
    unsigned i;
    out(0, ++frames);
    out(2, lives);
    out(3, gems_left);
    for (i = 0; i < FRAME_WAIT; i++) stall(0xFFFF);
}

void wait_frames(unsigned n) {
    while (n--) end_frame();
}

void draw_status() {
    unsigned x;
    fill(0, 0, 256, TOP, 0);
    x = draw_text(4, 5, "LEVEL ", 1, 7, 0);
    draw_digit(x, 5, level, 10, 0);
    x = draw_text(84, 5, "GEMS ", 1, 7, 0);
    draw_digit(x, 5, gems_left, 12, 0);
    x = draw_text(176, 5, "LIVES ", 1, 7, 0);
    draw_digit(x, 5, lives, 8, 0);
}

// Set up the map and the actors from the level's text, and draw it all
void start_level() {
    char *line;
    unsigned row, col, tile;
    out(1, level);
    gems_left = 0;
    slime_count = 0;
    player.shown_x = -1;
    for (row = 0; row < ROWS; row++) {
        line = levels[level - 1][row];
        for (col = 0; col < COLS; col++) {
            switch (line[col]) {
            case '#': tile = BRICK; break;
            case '=': tile = GRASS; break;
            case '^': tile = SPIKES; break;
            case '*': tile = GEM; gems_left++; break;
            case 'D': tile = DOOR; break;
            case 'P':
                tile = SKY;
                place(&player, col, row, PLAYER_STAND);
                break;
            case 'S':
                tile = SKY;
                place(slimes + slime_count, col, row, SLIME_UP);
                slimes[slime_count].vx = slime_count & 1 ? SLIME_SPEED : -SLIME_SPEED;
                slime_count++;
                break;
            default: tile = SKY;
            }
            map[row][col] = tile;
            draw_tile(col, row);
        }
    }
    draw_status();
}

// Slimes creep along, turning round at walls and at the edges of what they are on
void move_slime(struct actor *s) {
    int x, y, front;
    if (!s->alive) return;
    if (move_x(s)) s->vx = -s->vx;
    move_y(s);
    x = s->x >> 4;
    y = s->y >> 4;
    front = s->vx > 0 ? x + 13 : x + 2;
    if (s->on_ground && !solid_at(front, y + 16)) s->vx = -s->vx;
    s->flip = s->vx < 0;
    s->image = (frames >> 3) & 1 ? SLIME_DOWN : SLIME_UP;
}

// Does the player touch slime s? Squash it if landing on it from above; otherwise the player
// loses a life.
int touch_slime(struct actor *s) {
    int px = player.x >> 4, py = player.y >> 4;
    int sx = s->x >> 4, sy = s->y >> 4;
    if (!s->alive) return PLAYING;
    // the slime's body is x + 1 to x + 14 and y + 8 to y + 15
    if (px + 12 < sx + 1 || px + 3 > sx + 14 || py + 15 < sy + 8 || py + 2 > sy + 15) return PLAYING;
    if (player.vy > 0 && py + 15 < sy + 14) {
        s->alive = 0;
        player.vy = -BOUNCE_SPEED;
        return PLAYING;
    }
    return LOST_LIFE;
}

// Pick up any gem the player touches, and open the door when the last one is taken
void take_gems() {
    int x = player.x >> 4, y = player.y >> 4;
    int corner, cx, cy;
    unsigned row, col;
    for (corner = 0; corner < 4; corner++) {
        cx = x + (corner & 1 ? 12 : 3);
        cy = y + (corner & 2 ? 15 : 2);
        if (tile_at(cx, cy) != GEM) continue;
        row = cy >> 4;
        col = cx >> 4;
        map[row][col] = SKY;
        redraw_tile(col, row);
        gems_left--;
        draw_status();
        if (gems_left == 0) {
            // open the door (there is one in every level)
            for (row = 0; row < ROWS; row++)
                for (col = 0; col < COLS; col++)
                    if (map[row][col] == DOOR) {
                        map[row][col] = OPEN_DOOR;
                        redraw_tile(col, row);
                    }
        }
    }
}

// One frame of play
int play_frame() {
    unsigned pad = in(0), i;
    int x, y, outcome;

    player.vx = 0;
    if (pad & PAD_LEFT) player.vx = -RUN_SPEED;
    if (pad & PAD_RIGHT) player.vx = RUN_SPEED;
    if (player.vx) player.flip = player.vx < 0;
    if (pad & (BUTTON_A | PAD_UP) && player.on_ground) player.vy = -JUMP_SPEED;
    move_x(&player);
    move_y(&player);
    player.image = player.vx && (frames >> 2) & 1 || !player.on_ground ? PLAYER_WALK : PLAYER_STAND;

    for (i = 0; i < slime_count; i++) move_slime(slimes + i);

    x = player.x >> 4;
    y = player.y >> 4;
    if (y > ROWS * TILE) return LOST_LIFE;                       // down a pit
    if (tile_at(x + 4, y + 14) == SPIKES || tile_at(x + 11, y + 14) == SPIKES) return LOST_LIFE;
    take_gems();
    if (tile_at(x + 8, y + 8) == OPEN_DOOR) return CLEARED;
    for (i = 0; i < slime_count; i++) {
        outcome = touch_slime(slimes + i);
        if (outcome != PLAYING) return outcome;
    }

    for (i = 0; i < slime_count; i++) show(slimes + i);
    show(&player);
    end_frame();
    return PLAYING;
}

// A message across the middle of the map
void banner(char *text, unsigned color) {
    unsigned length = 0;
    while (text[length]) length++;
    fill(0, 112, 256, 32, 0);
    draw_text(128 - length * 6, 120, text, 2, color, 0);
}

// Show the player blinking where they were caught
void lose_life() {
    unsigned i;
    for (i = 0; i < 8; i++) {
        player.alive = i & 1;
        show(&player);
        wait_frames(4);
    }
}

void title_screen() {
    out(1, 0);
    fill(0, 0, 256, 256, 1);
    draw_text(38, 40, "GEM CAVERN", 3, 12, 1);
    draw_text(52, 120, "COLLECT THE GEMS", 1, 7, 1);
    draw_text(52, 132, "THEN FIND THE DOOR", 1, 7, 1);
    draw_text(40, 160, "D-PAD 1 MOVES  A JUMPS", 1, 6, 1);
    draw_text(70, 200, "PRESS A TO START", 1, 10, 1);
    while (in(0) & BUTTON_A) end_frame();       // let go of A first
    while (!(in(0) & BUTTON_A)) end_frame();
}

int main() {
    int outcome;
    for (;;) {
        title_screen();
        lives = 3;
        level = 1;
        while (lives && level <= LEVELS) {
            start_level();
            wait_frames(15);
            do outcome = play_frame(); while (outcome == PLAYING);
            if (outcome == CLEARED) {
                level++;
                banner(level <= LEVELS ? "WELL DONE!" : "YOU WIN!", 10);
                wait_frames(60);
            } else {
                lose_life();
                lives--;
                banner(lives ? "OUCH!" : "GAME OVER", 8);
                wait_frames(60);
            }
        }
    }
}
`;export{e as default};
var e=`@define x_pos $6\r
@define y_pos $7\r
@define color $8\r
\r
.frame\r
    LDI y_pos 0\r
    .line\r
        LDI x_pos 0\r
        .line_loop\r
            GFXSP color x_pos y_pos\r
            ADD color color 1\r
            AND color color 0xF\r
            ADD x_pos x_pos 1\r
            ADD $0 x_pos 256\r
            BLT .line_loop\r
        ADD color color 1\r
        AND color color 0xF\r
        ADD y_pos y_pos 1\r
        ADD $0 y_pos 256\r
        BLT .line\r
    ADD color color 1\r
    AND color color 0xF\r
    BRN .frame\r
`;export{e as default};
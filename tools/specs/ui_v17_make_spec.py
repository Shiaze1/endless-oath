import json
items = []
def box(id, src, b, mode='keep', **kw):
    d = {'id': id, 'src': src, 'box': list(b), 'mode': mode}; d.update(kw); items.append(d)
R = '02_arvore_runas.png'
def node(id, b, inset=7):  # rune node: outer frame box -> inner icon
    x0, y0, x1, y1 = b
    box('runes/' + id, R, (x0 + inset, y0 + inset - 1, x1 - inset, y1 - inset + 1), 'keyout', tol=24, outline=26)
runes = {
 'exp_book': (205,226,260,275), 'exp_boots': (284,206,340,254), 'exp_spyglass': (369,210,425,255), 'exp_tent': (441,251,496,300),
 'exp_mountain': (285,278,341,327), 'exp_lantern': (369,276,425,325), 'exp_signpost': (442,320,497,369),
 'cmb_swords': (550,189,604,239), 'cmb_gauntlet': (660,190,714,239), 'cmb_target': (750,190,804,239), 'cmb_burst': (611,232,665,281),
 'cmb_heart': (701,251,756,301), 'cmb_shield': (805,237,859,287), 'cmb_slash': (550,262,604,312), 'cmb_blades': (636,295,690,345), 'cmb_arm': (761,300,815,350),
 'loot_coins': (937,215,991,264), 'loot_chest': (1026,211,1080,262), 'loot_bag': (1117,222,1172,272), 'loot_gemcrown': (891,266,945,314),
 'loot_key': (978,279,1031,326), 'loot_gems': (1056,277,1109,326), 'loot_treasure': (891,321,945,370),
 'ess_vortex': (159,432,214,482), 'ess_potion': (263,415,318,465), 'ess_crystal': (377,401,433,451), 'ess_hourglass': (226,476,280,524),
 'ess_lotus': (327,465,382,513), 'ess_lotus_blue': (417,474,472,523), 'ess_chalice': (487,431,543,482),
 'boss_jester': (867,431,921,481), 'boss_demon': (942,401,998,451), 'boss_crown': (1067,418,1122,467), 'boss_spike': (1158,431,1212,481),
 'boss_demon2': (1006,465,1061,515), 'boss_skull': (930,485,985,533), 'boss_blood': (1091,487,1145,536),
 'pre_crown': (211,610,266,660), 'pre_banner': (315,599,369,649), 'pre_star': (430,588,485,637), 'pre_trophy': (538,610,592,660),
 'pre_laurel': (280,657,335,707), 'pre_book': (372,657,426,706), 'pre_emblem': (461,657,516,707),
 'env_leaf': (829,611,883,660), 'env_mushroom': (900,588,952,637), 'env_waterfall': (998,609,1052,659), 'env_crystals': (1078,596,1131,646),
 'env_wind': (872,674,926,722), 'env_sun': (940,657,995,707), 'env_snow': (1027,674,1081,722), 'env_rock': (1106,657,1161,707),
}
for k, b in runes.items(): node(k, b)
for k, b in {'lock': (186,291,237,336)}.items(): box('runes/node_lock', R, b)
# branch emblems (round medallions), keep frame, key out the dark surroundings
emb = {'exploracao': (202,151,268,214), 'combate': (604,131,667,194), 'saque': (959,155,1025,210), 'essencia': (164,362,230,422),
       'chefes': (1000,361,1062,422), 'prestigio': (225,546,287,602), 'ambiente': (956,546,1020,600)}
for k, b in emb.items(): box('runes/emblem_' + k, R, b, 'keyout', tol=20, outline=22, ring=1)
box('runes/root', R, (618, 388, 798, 568), 'keep')
box('runes/diamond', R, (691, 341, 725, 375), 'keyout', tol=30, outline=40)
box('runes/gem_purple', R, (569, 367, 605, 400), 'keyout', tol=20, outline=22, ring=1)
box('runes/gem_blue', R, (570, 470, 602, 503), 'keyout', tol=20, outline=22, ring=1)
# backdrop pieces (no nodes/text inside): castle silhouette and the side statues
box('runes/castle', R, (598, 640, 822, 772), 'keep')
box('runes/statue_l', R, (0, 262, 130, 790), 'keep')
# talents (Nyra column A/B/C share rows; icons above the rank label)
T = '03_talentos_nyra.png'
cols = {'a': 0, 'b': 289, 'c': 579}
names = {'a': ['root', 'r1a', 'r1b', 'r1c', 'r2a', 'r2b', 'r2c', 'r3a', 'r3b', 'r3c', 'apex'],
         'b': ['root', 'r1a', 'r1b', 'r1c', 'r2a', 'r2b', 'r2c', 'r3a', 'r3b', 'r3c', 'apex'],
         'c': ['root', 'r1a', 'r1b', 'r1c', 'r2a', 'r2b', 'r2c', 'r3a', 'r3b', 'r3c', 'apex']}
base = [(509,342,573,398), (422,446,476,494), (512,446,568,494), (603,446,657,494),
        (422,545,476,591), (512,545,568,591), (603,545,657,591),
        (422,642,476,688), (512,642,568,688), (603,642,657,688), (514,737,568,783)]
for c, off in cols.items():
    for n, b in zip(names[c], base):
        box(f'talents/nyra_{c}_{n}', T, (b[0] + off, b[1], b[2] + off, b[3]), 'keyout', tol=22, outline=24)
for c, (x0, x1) in {'sombras': (400, 680), 'precisao': (693, 968), 'caca': (985, 1262)}.items():
    box(f'talents/arch_{c}', T, (x0, 118, x1, 236), 'keep')
# inventory item icons (grid)
items.append({'grid': {'xs': [637, 711, 783, 857, 930, 1004, 1080, 1153, 1226], 'ys': [238, 325, 408, 492, 576, 662], 'inset': 9},
              'src': '01_inventario.png', 'mode': 'keyout', 'tol': 22, 'outline': 24, 'prefix': 'items/',
              'names': ['sword_fire', 'shield_lion', 'mace_spiked', 'staff_moon', 'bow_long', 'wand_ice', 'staff_fire', 'spear_blood',
                        'boots_leather', 'helm_knight', 'helm_winged', 'hood_grey', 'crown_gold', 'hood_red', 'armor_gold', 'armor_steel',
                        'armor_light', 'armor_crimson', 'gloves_steel', 'gloves_gold', 'boots_bronze', 'boots_crimson', 'bracelet_gold', 'bracelet_ruby',
                        'ring_ruby', 'ring_sapphire', 'ring_amethyst', 'ring_garnet', 'amulet_ruby', 'amulet_star', 'amulet_amethyst', 'amulet_sun',
                        'earring_ruby', 'earring_sapphire', 'earring_emerald', 'emblem_tree', 'lantern', 'chalice', 'hourglass', 'grimoire']})
# weapon archetype art (above the baked label)
I = '01_inventario.png'
box('items/arch_sword_shield', I, (508, 312, 596, 372), 'keyout', tol=22, outline=24)
box('items/arch_greatsword', I, (508, 432, 596, 492), 'keyout', tol=22, outline=24)
box('items/arch_mace_shield', I, (508, 552, 596, 612), 'keyout', tol=22, outline=24)
box('items/quiver', I, (371, 638, 419, 699), 'keyout', tol=22, outline=24)
box('icons/gold', I, (540, 852, 581, 892), 'keyout', tol=20, outline=22)
box('icons/essence', I, (865, 852, 905, 892), 'keyout', tol=20, outline=22)
# chests
C = '06_camara_saque.png'
for k, (x0, x1, y0) in {'common': (304, 430, 130), 'uncommon': (491, 616, 130), 'rare': (676, 804, 130), 'epic': (864, 994, 128),
                        'legendary': (1058, 1199, 124), 'mythic': (1259, 1389, 126), 'ancestral': (1456, 1609, 122)}.items():
    box('chests/' + k, C, (x0, y0, x1, 207), 'keyout', tol=20, outline=20, ring=2)
box('scenes/chest_stage', C, (374, 360, 998, 692), 'keep')
box('scenes/floor_banner', C, (14, 362, 358, 488), 'keep')
# cube
K = '04_cubo_arcano.png'
box('scenes/cube_stage', K, (296, 258, 1336, 705), 'keep')
box('scenes/cube_icon', K, (18, 108, 278, 282), 'keep')
box('scenes/cube_gryphon_l', K, (300, 728, 420, 836), 'keyout', tol=20, outline=20)
box('scenes/cube_gryphon_r', K, (1214, 728, 1334, 836), 'keyout', tol=20, outline=20)
box('scenes/cube_side', K, (1342, 690, 1662, 860), 'keep')
box('icons/triquetra', K, (326, 132, 390, 192), 'keyout', tol=22, outline=24)
# portals
P = '05_portais.png'
box('scenes/portal_map_act1', P, (22, 300, 1312, 812), 'keep')
box('scenes/portal_arch', P, (60, 86, 332, 210), 'keep')
box('scenes/floor_preview_act1', P, (1345, 298, 1656, 400), 'keep')
for k, b in {'done': (74, 840, 122, 890), 'star': (265, 840, 313, 890), 'crown': (449, 838, 501, 890), 'boss': (684, 836, 734, 890),
             'portal': (858, 840, 910, 890), 'lock': (1060, 840, 1104, 890)}.items():
    box('icons/mk_' + k, P, b, 'keyout', tol=26, outline=28)
for i, (x0, x1) in enumerate([(70, 140), (254, 324), (426, 496), (598, 668), (770, 840), (944, 1014), (1119, 1189)]):
    box(f'scenes/act_{i + 1}', P, (x0, 226, x1, 290), 'keep')
# header art and frames
box('frame/header_left', I, (0, 0, 470, 96), 'keep')
box('frame/header_right', I, (1214, 0, 1548, 96), 'keep')
box('frame/banner', I, (440, 0, 540, 104), 'keyout', tol=18, outline=18)
box('frame/plaque', I, (520, 6, 1150, 96), 'keep')
box('frame/btn_square', I, (1556, 18, 1608, 66), 'keep')
# status icons
S = '07_status_heroi.png'
for k, y in zip(['hp', 'atk', 'def', 'crit', 'critdmg', 'aspd', 'lifesteal'], [352, 377, 402, 427, 452, 478, 503]):
    box('icons/stat_' + k, S, (527, y, 553, y + 23), 'keyout', tol=20, outline=20, ring=1)
for k, y in zip(['skill', 'aoe', 'boss', 'elite', 'troops', 'pen', 'cdr', 'cost'], [352, 377, 402, 427, 452, 478, 503, 527]):
    box('icons/stat_' + k, S, (925, y - 1, 951, y + 22), 'keyout', tol=20, outline=20, ring=1)
for k, y in zip(['regen', 'heal_in', 'heal', 'ls_eff', 'shield', 'shield_regen', 'shield_dur'], [352, 377, 402, 427, 452, 478, 503]):
    box('icons/stat_' + k, S, (1299, y, 1327, y + 23), 'keyout', tol=20, outline=20, ring=1)
json.dump({'note': 'V1.7: elementos individuais recortados das artes conceituais (provisório até os assets finais). Nunca telas inteiras.', 'items': items},
          open('/home/user/endless-oath/tools/specs/ui_v17.json', 'w'), indent=1)
print(len(items))

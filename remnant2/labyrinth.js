(window.WORLDS=window.WORLDS||{}).labyrinth={
 "name": "Labyrinth",
 "title": "The Labyrinth and its Sentinel",
 "lead": "Get the key, survive the cubes, then open a door to the next world.",
 "next": {
  "title": "Find your way through",
  "steps": [ [ "Reach the shifting portal", "From Fractured Ingress, face the big portal, go left under the stairs, then right. If it's shut, go through the Entangled Gauntlet and the maze first." ], [ "Wait for the right view", "Enter when you see a platform with a checkpoint crystal and a foggy wall." ], [ "Shoot the orb above the altar", "This starts the golem waves in the Colosseum of Ruin." ], [ "Take the Master Portal Key", "Beat the Elite Golem and a door opens. Use the key at the big portal in Fractured Ingress." ], [ "Beat the Sentinel and meet the Keeper", "He's in the Inner Sanctum. You get the Biome Portal Key there." ], [ "Open the next world", "Use the key on closed circular portals around Fractured Ingress and the Entangled Gauntlet. It isn't used up. I found no guide that says which door leads where." ]
  ]
 },
 "choices": null,
 "warn": [
  [ "Rolling cubes ignore your health", "A solid side landing on you is instant death, whatever armor you wear."
  ],
  [ "Red glitched doors stay shut", "Don't waste time on them."
  ],
  [ "The orb event can be missing", "Game Rant suggests restarting the area if it doesn't appear."
  ]
 ],
 "bosses": [
  { "n": "Labyrinth Sentinel", "tag": "Required boss", "where": "Past the big portal", "weak": "Glowing white squares. Nothing else works, including status effects", "tip": "Any gun works, because each hit removes a set share of its health. Use one that fires fast.", "moves": [ [ "Cube rolls at you", "Stand where a broken side will land, or get off its path. Hold still inside the hole." ], [ "Black energy balls", "One bullet destroys each." ], [ "Slow hologram", "It covers a wide area. Leave as soon as it appears." ] ], "vars": [ [ "Survivor", "12 squares", "12 sides already open" ], [ "Veteran", "16 squares", "8 sides open" ], [ "Nightmare", "20 squares", "4 sides open" ], [ "Apocalypse", "24 squares", "None open" ], [ "Beat it on any difficulty", "Conflux Prism", "Cube Gun handgun" ] ], "varh": [ "Difficulty", "To break", "Head start" ], "note": "It has no alternate kill. Difficulty changes the number of squares.", "link": [ "Practise the cube roll and count squares", "sentinel.html" ]
  },
  { "n": "Elite Golem", "tag": "Event boss", "where": "Colosseum of Ruin", "weak": "The big glowing sphere in its head", "tip": "It arrives after the waves, so save your mods.", "moves": [ [ "Area attacks", "Keep your distance and aim up at the head." ] ], "vars": [ [ "Finish the event", "Master Portal Key", "Also the Amplitude trait" ] ]
  },
  { "n": "Bastion", "tag": "Optional", "where": "Hidden area towards the Labyrinth Staff", "weak": "The big glowing cube in its head", "tip": "Drop down the centre hole so it follows, take the portal back up, then shoot down at it. It can't climb out.", "moves": [], "vars": [ [ "Beat it", "Vengeful Strike", "Mutator" ] ]
  }
 ],
 "enemies": [
  [ "Small Golem", "Golem", "Glowing eye hole in the head", "Attacks in groups.", "Thin them out with headshots before an Elite Golem arrives."
  ],
  [ "Golem Charger", "Golem", "Glowing cube at the back of its head", "Charges.", "Sidestep so it hits a wall. It staggers and shows its back."
  ],
  [ "Golem Slinger", "Golem", "Glowing cube on top of its head", "Throws debris that splits. Slams and slides up close.", "Dodge sideways early, before the debris splits, and fight at range."
  ],
  [ "Greater Golem", "Golem elite", "Glowing cube on top of its head", "Throws smaller golems, launches its head, buries an arm and explodes.", "Back away when the arm goes into the ground. Shoot from higher ground if you can."
  ],
  [ "Ruin Slab", "Golem elite", "Cube floating above it", "Slams down with a shockwave and summons golems.", "The slam breaks its shields. Dodge the wave, then hit the cube before it lifts off."
  ],
  [ "Energy Sphere", "Golem", "Glowing core", "Ranged energy shots.", "It barely takes damage while closed. Wait for it to open."
  ]
 ],
 "items": [
  [ "lab", "Labyrinth items", "Several need the Biome Portal Key from after the boss.", [ [ "Master Portal Key", "Quest item", "Colosseum of Ruin", [ "Shoot the orb, clear the waves and beat the Elite Golem." ] ], [ "Amplitude", "Trait", "Colosseum of Ruin", [ "Complete the same orb event." ] ], [ "Biome Portal Key", "Quest item", "Inner Sanctum", [ "Meet the Keeper after the Sentinel." ] ], [ "Cube Gun", "Weapon", "Labyrinth Sentinel", [ "Take the Conflux Prism to McCabe in Ward 13. Its shield absorbs up to 500 damage." ] ], [ "Leto's stash and the Chicago Typewriter", "Weapon", "Hidden portal", [ "From Fractured Ingress, take the stairs to the right of the giant portal.", "Take the first right at the top and cross the broken bridge.", "Go behind the portal there, look over the edge and drop into the hidden portal below.", "Go on to the locked door and use the Biome Portal Key. The Leto Mark II armor is there too." ] ], [ "Vengeful Strike", "Mod or mutator", "Bastion", [ "Beat Bastion in the hidden area towards the Labyrinth Staff." ] ], [ "Polygun", "Weapon", "Hidden sparkling cubes", [ "Break 13 hidden cubes in a set order without anyone dying. The first is near the Fractured Ingress crystal.", "I found no written order for the other twelve. The wiki ties this to The Forgotten Kingdom DLC." ] ], [ "Strange Box (Archon archetype)", "Archetype", "The Backrooms, by the corrupted portal", [ "This needs a full set of gear: Explorer with Fortune Hunter, Invader with Worm Hole, Ford's Scattergun, Cube Gun, Labyrinth Staff, Realmwalker armor, Void Heart and Leto's Amulet.", "Add four rings: Amber Moonstone, Black Cat Band, Anastasija's Inspiration and Zania's Malice.", "Use the Biome Portal Key on the corrupted door, then collect the box quickly. Wallace makes it into the Hexahedron." ] ] ]
  ]
 ],
 "extra": [],
 "src": [
  [ "Fextralife: The Labyrinth", "https://remnant2.wiki.fextralife.com/The_Labyrinth"
  ],
  [ "Wiki.gg: Labyrinth Sentinel", "https://remnant2.wiki.gg/wiki/Labyrinth_Sentinel"
  ],
  [ "Game Rant: Master Portal Key", "https://gamerant.com/remnant-2-how-beat-energy-event-get-master-portal-key/"
  ],
  [ "Foggy Productions: The Labyrinth", "https://foggyproductions.com/guides/remnant-ii/topic/the-labyrinth-collectibles"
  ],
  [ "Gamer Pillar: Labyrinth", "https://gamerpillar.com/labyrinth-full-walkthrough-all-puzzles-secrets-items-remnant-2/"
  ],
  [ "Hold To Reset: Archon", "https://holdtoreset.com/remnant-2-archon-archetype-unlock/"
  ]
 ]
};

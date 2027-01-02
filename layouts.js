// Common layouts, as an owner says them and as they are written, for the prompt
// that turns a description into the DSL (web/llm.js). All made up, and none from
// the eval's houses. server/layouts.test.mjs puts each one through the engine.
export const LAYOUTS = [
  {
    shows: "a hall down the middle, whose place was not said, with rooms down both sides",
    said: "It's a bungalow with a hall running down the middle, 1.4 m wide. The lounge is front left, 3.9 m wide and 5 m deep, and the kitchen is back left. Bedroom 1 is front right and bedroom 2 is back right. The bathroom is on the right, between the two bedrooms, 2 m deep. You get into the lounge and bedroom 1 from the hall.",
    dsl: `storey ground {
  room lounge { width 3900; depth 5000; on wall A; from wall D 0; walls { right E }; door on wall E }
  room hall { width 1400; on wall E; from wall D 0; walls { right F } }
  room kitchen { on wall A; from wall B 0 }
  room bedroom-1 { on wall C; from wall D 0; walls { rear G }; door on wall F }
  room bathroom { depth 2000; on wall C; from wall G 0; walls { rear H } }
  room bedroom-2 { on wall C; from wall B 0 }
}`,
    why: "The hall is next to the lounge, so it stands on the lounge's right wall. Every room has its `on wall` and `from wall`, sizes known or not. \"Between the two bedrooms\" is behind the front one: from its rear wall. A door is on the wall the two rooms share.",
  },
  {
    shows: "an L-shaped kitchen across the back that comes forward behind the hall",
    said: "The hall is front left, 1.9 m wide and 4 m deep, with the stairs in it. The living room is front right. The kitchen diner goes across the whole back and is L-shaped: a bit of it comes forward behind the hall. There's a door from the hall to the living room and one from the hall to the kitchen.",
    dsl: `storey ground {
  room hall { width 1900; depth 4000; on wall A; from wall D 0; walls { right E; rear F }; stair { width ? }; door on wall E; door on wall F }
  room living { on wall C; from wall D 0; walls { rear G } }
  room kitchen-diner { on wall B; from wall A 0; part { on wall F; from wall A 0 } }
}`,
    why: "The `part` stands on the hall's rear wall. It names no walls: the wall between it and the living room is the hall's right wall carrying on, which is E already.",
  },
  {
    shows: "a terrace: two rooms one behind the other beside a long hall, and an old back addition",
    said: "Victorian mid-terrace. The hall runs along the left, 1.1 m wide. The front room is 3.6 m by 3.8 m deep and the dining room is behind it. The kitchen is in the back addition, on the left, 2.8 m wide and 4.5 m out. You go through the dining room to get to the kitchen.",
    dsl: `rear-extension { width 2800; depth 4500; from wall A 0; built with-house; walls { left K; rear L; right M } }
storey ground {
  room hall { width 1100; on wall A; from wall D 0; walls { right E } }
  room front-room { width 3600; depth 3800; on wall E; from wall D 0; walls { rear F } }
  room dining { on wall E; from wall F 0; door on wall B }
  room kitchen { on wall K; from wall L 0 }
}`,
    why: "The dining room is behind the front room: from its rear wall. The kitchen is a room in the back addition, on that part's walls, and its door to the dining room is on the house's rear wall B.",
  },
  {
    shows: "upstairs: bedrooms down one side, the bathroom and landing on the other",
    said: "Upstairs the main bedroom is at the front on the right, 3.7 m wide and 4 m deep, and the second bedroom is behind it. The box room is front left. The bathroom is back left, 1.9 m wide and 2.4 m deep. The landing is between the box room and the bathroom.",
    dsl: `storey first {
  room bedroom-1 { width 3700; depth 4000; on wall C; from wall D 0; walls { left N; rear O } }
  room bedroom-2 { on wall C; from wall O 0 }
  room box-room { on wall A; from wall D 0; walls { rear P } }
  room bathroom { width 1900; depth 2400; on wall A; from wall B 0; walls { front Q } }
  room landing { on wall P; from wall A 0 }
}`,
    why: "The letters go on from those used downstairs: a wall upstairs is another wall.",
  },
];

export const layoutsText = LAYOUTS.map((l) => `- ${l.shows[0].toUpperCase()}${l.shows.slice(1)}.\n  They said: "${l.said}"\n\n\`\`\`\n${l.dsl}\n\`\`\`\n  ${l.why}`).join("\n\n");

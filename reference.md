# Planning DSL reference (version 0.2)

The language people write: things with their properties in braces. A file's first
line is `dsl 0.2`; it is read with `grammar/planning.grammar`. This is the only way
the language is written.

Written by `plandsl reference`. Don't edit it by hand: change the grammar and run

```
cargo run -q -p plandsl -- reference > docs/reference.md
```

## How to write it

```
Writing it
  A thing is a header line, then its properties in braces:
      room living {
        width 3860
        depth 3800 about
        on wall C
        from wall D 0
      }
  Properties end at a new line or `;`, so short things fit on one line:
      boundary { front 2600; rear 2400 }
  The header says what the thing is (its kind, its side, its name). Every
  measurement is its own named property. Properties come in any order; a missing
  one is the same as `?`, not known yet.
  The engine numbers rooms, doors and windows on the drawings itself, and
  keeps the numbers in the `numbers` block at the end of the file.

Schemes and revisions
  A scheme or revision says only what it adds, changes and removes on the
  block it is based on. A thing written plainly is new. `change` before a
  thing alters the one it is based on, found by what it is (a room by its
  name, a window by its wall and name); what it leaves out stays as it was:
      storey first {
        change room bedroom-4 { depth 3300 }
        room bathroom { change window on wall B { width 900 } }
      }
  `change` and `remove` find a window by the wall it was on before.
  A storey, and a room or extension that itself only holds `change` and
  `remove`, is reached without `change`; what is
  written plainly inside a changed room is new, and a `part` in it replaces
  all the room's parts. `remove` takes a thing away where it is: in the
  scheme `remove garage`, `remove chimney left`, `remove dormer rear`,
  `remove rear-extension`; in a storey `remove room study`; in a room
  `remove window on wall A`, `remove door on wall B garden`,
  `remove fixture basin-2`, `remove stair`, `remove opening on wall B`,
  `remove open-to ground.dining`. Rooflights go with `change rooflights
  rear-extension { count 0 }`.
  A design option is a scheme based on `existing` holding only its changes.

Names
  A wall may have one window, one door and one opening without a name; any
  further one takes a name after the wall (`window on wall B garden { ... }`), and
  `change` and `remove` find it by that name.

Where things go
  Everything stands on a wall, a distance from a wall that meets it:
      on wall D; from wall A 380
  Every wall has one name in the whole house, on every floor. A, B, C and D are
  the house's own left, rear, right and front walls, the first ones, for good: they
  keep their names and their place when something is built against one, and when
  one is taken out. Any other wall is named by what makes it, where that is
  written, by the side of it the wall is:
      side-extension left { ...; walls { left K; front L; rear M } }
      room hall { ...; walls { right E; rear F } }
  and everything else that touches the wall uses that name: the living room
  beside the hall has its door `on wall E`, the kitchen behind stands `on wall F`.
  A side that is on a wall there already (the house's, an extension's, another
  room's) is that wall: it is not named again, and naming it differently is an
  error that says which wall it is. A side that only carries on in line with a
  room's wall takes that wall's name, unless it is given one of its own. With a
  side extension on the left, its right-hand wall is the house's wall A.
  A name is capital letters, with digits if wanted (K, AB, K2), and is given once.
  A wall nobody names is given one by the engine that starts with `_`
  (`_ground-hall-rear`), shown by `plandsl walls`; to put something on it or
  measure from it, name it.
  The distance is from the wall named to the nearest edge of the thing; the two
  walls must meet at a corner.
    room      `on wall A; from wall D 0` is inside the house's left wall, in its
              front corner. On a wall a room made, it stands on the far side:
              `on wall F; from wall A 0` is behind the hall. On an extension's wall,
              inside the extension. Where two things have a side on both walls,
              the first written is meant, or say which: `on wall F beside
              ground.living`. In a dormer: `on wall A; from wall N 0`, N being
              the dormer's face (`dormer rear { walls { rear N } }`).
    part      on a wall of its own room as it is without the part, no wall
              between; the walls the part adds are named in the part:
              `part { width 1400; depth 2500; on wall K; from wall C 0; walls { rear P; left Q } }`
    window, door, opening, fitting, stairs    on a wall of the room they are in,
              from another wall of that room.
    porch, conservatory, extensions, dormers    which side of the house they are on
              is known, so only `from wall A 900`: along that wall of the house, from
              the house's own wall A. A porch that starts 1400 further left, in front
              of a side extension, is `from wall A -1400`.
  In a room that is not placed yet, A, B, C and D stand for its own left, rear,
  right and front.
  `out N` stands a room or a fitting that much further off its wall: a room 3300
  from the inside of the left wall is `on wall A; from wall D 0; out 3300`.
  A distance may be negative: `from wall A -300` starts 300 beyond the corner.
  left, right, front and rear always mean as seen from the street. `width` is left
  to right and `depth` front to back, for a part too, whichever wall it is on; only
  a fitting's `size` is along its wall x out from it.
```

In a scheme or revision, `change` may come before: [room](#room), [window](#window), [door](#door), [opening](#wall-opening), [fixture](#fixture), [stair](#stair), [bay](#bay), [roof](#room-roof), [storey](#storey), [side-extension](#side-extension), [floor](#side-floor), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [dormer](#dormer), [garage](#garage), [chimney](#chimney), [conservatory](#conservatory), [outbuilding](#outbuilding), [main-roof](#main-roof), [footprint](#footprint), [walls](#walls), [rooflights](#rooflights).

## The example house

A made-up house, in full:

```
dsl 0.2
project "12 Example Close"
address "Exampleton EX1 2AB"
council bromley 2024-12-12
front-faces south-east
application householder
applicant "A. Example"
issue "P1" date 2026-12-15
survey-source owner ""
ownership certificate A
biodiversity-gain householder
agricultural-holding no
flood-zone 1
conservation-area no
protected-land no
listed-building no
article-4 no
ground-levels flat
trees none
other-land none
photos 9
location-roads "Example Close" "Sample Road"

site {
  house semi-detached
  side right {
    party-wall
    neighbour "14" {
      rear-extension { depth 3000 }
      size { width 6300; eaves 5200; ridge 8100 }
    }
  }
  side left {
    boundary { front 2600; rear 2400 }
    neighbour "10" {
      roof hip
      dormer no
      size { width 6300; eaves 5300; ridge 8300 }
      house { front 0; rear 0; gap 1000 }
    }
  }
  plot { front 6500; rear 14000 }
  road "Example Close"
  location-map "example-close-map.png" across 371250 copyright "Sample map of a made-up street. Not a licensed map."
  location-site x 185000 y 135000 facing 135
}

existing {
  ground-level -150
  main-roof hip { eaves 5300; ridge 8100 }
  footprint { width 6165; depth 8200 }
  garage left { width 2400; depth 5000 }
  chimney right
  storey ground {
    floor 0
    ceiling 2500
    room hall {
      width 1800
      depth 3800
      on wall A
      from wall D 0
      walls { right E; rear F }
      door on wall D { width 900; from wall A 450; opens-into ground.hall; hinge left }
      stair { width 900; rises front-to-rear; start 950 }
    }
    room living {
      width 3860
      depth 3800
      on wall C
      from wall D 0
      bay curved { width 2400; projection 600 }
      window on wall D {
        width 2400
        height 1500
        sill 800
        from wall E 750
        glazing clear
        opening openable
      }
      door on wall E { width 800; from wall D 300; opens-into ground.living; hinge front }
    }
    room kitchen {
      width 5760
      depth 3760
      on wall F
      from wall C 0
      door on wall F { width 800; from wall A 1000; opens-into ground.kitchen; hinge right }
      window on wall B {
        width 1800
        height 1100
        sill 1000
        from wall C 500
        glazing clear
        opening openable
      }
    }
  }
  storey first {
    floor 2750
    ceiling 2400
    room bedroom-1 {
      width 3600
      depth 3900
      on wall C
      from wall B 0
      walls { left G; front H }
      door on wall G { width 760; from wall H 100; opens-into first.bedroom-1; hinge front }
      window on wall B {
        width 1500
        height 1200
        sill 900
        from wall C 1000
        glazing clear
        opening openable
      }
    }
    room bedroom-2 {
      width 3600
      depth 3660
      on wall C
      from wall D 0
      door on wall G { width 760; from wall D 2600; opens-into first.bedroom-2; hinge rear }
      window on wall D {
        width 1800
        height 1200
        sill 900
        from wall C 900
        glazing clear
        opening openable
      }
    }
    room bedroom-3 {
      width 1900
      depth 2400
      on wall A
      from wall D 0
      walls { rear I }
      door on wall I { width 760; from wall A 1000; opens-into first.bedroom-3; hinge right }
      window on wall D {
        width 900
        height 1200
        sill 900
        from wall A 500
        glazing clear
        opening openable
      }
    }
    room bathroom {
      width 2000
      depth 2900
      on wall A
      from wall B 0
      walls { front J }
      window on wall A {
        width 600
        height 900
        sill 1500
        from wall J 1200
        glazing obscure
        opening fixed-below 1700
      }
      fixture bath { size 1700 x 700; on wall B; from wall A 0 }
      door on wall J { width 700; from wall A 1200; opens-into first.bathroom; hinge right }
    }
    room landing { width 2060; depth 2160; on wall I; from wall A 0 }
  }
}

scheme proposal based-on existing {
  remove garage
  side-extension left {
    storeys 2
    roof hip
    floor ground {
      setback 0
      side-space { gap 1000 }
    }
    floor first {
      setback 0
      side-space { gap 1000 }
    }
    walls { left K; front L }
  }
  rear-extension {
    width full
    depth 3500
    storeys 1
    walls { left M; rear N }
    roof flat { eaves 3000; top 3000 assumed }
  }
  rooflights rear-extension { count 2 }
  material walls match "brick to match the existing house"
  material roof match "plain clay tiles to match"
  material windows match "white uPVC to match"
  storey ground {
    room study {
      width 1130
      depth 4000
      on wall K
      from wall L 0
      walls { rear O }
      door on wall A { width 800; from wall L 100; opens-into ground.study; hinge rear }
      window on wall L {
        width 600
        height 1200
        sill 900
        from wall K 260
        glazing clear
        opening openable
      }
    }
    room family {
      width 7025
      depth 3230
      on wall M
      from wall N 0
      door on wall B { type french; width 1600; from wall M 3000; opens-into ground.family; hinge left }
      door on wall N { width 3000; from wall M 2000; type sliding }
    }
    # The kitchen's rear window would look into the extension, so it goes.
    room kitchen { remove window on wall B }
    # Behind the study, the rest of the side extension downstairs.
    room utility {
      width 1130
      depth 3560
      on wall O
      from wall K 0
      door on wall A { width 800; from wall O 1500; opens-into ground.utility; hinge front }
    }
  }
  storey first {
    room bedroom-4 {
      width 1130
      depth 3600
      on wall K
      from wall L 0
      walls { rear P }
      window on wall K {
        width 600
        height 1000
        sill 1100
        from wall L 1500
        glazing obscure
        opening fixed-below 1700
      }
      door on wall A { width 700; from wall L 2550; opens-into first.bedroom-4; hinge front }
    }
    room dressing {
      width 1130
      depth 3960
      on wall P
      from wall K 0
      door on wall P { width 700; from wall K 200; opens-into first.dressing; hinge left }
    }
    # The bathroom's flank window now faces the extension, so it goes (an extract fan replaces it).
    room bathroom { remove window on wall A }
  }
}

revision after-pre-app based-on proposal {
  side-extension {
    change floor first { setback 300 }
  }
  storey first {
    change room bedroom-4 { depth 3300; on wall K; from wall L 0 }
  }
}

alias first.bedroom-4 "Mia's room"
```

## What goes inside what

| Thing | Holds |
|---|---|
| top level | [dsl](#dsl), [project](#project), [address](#address), [council](#council), [front-faces](#front-faces), [tag-counters](#tag-counters), [numbers](#numbers), [alias](#alias), [application](#application), [applicant](#applicant), [issue](#issue), [revision-note](#revision-note), [issued-sheet](#issued-sheet), [submit](#submit), [versions-issued](#versions-issued), [survey-source](#survey-source), [pre-app](#pre-app), [precedent](#precedent), [ownership](#ownership), [biodiversity-gain](#biodiversity), [agricultural-holding](#agricultural-holding), [flood-zone](#flood-zone), [conservation-area](#conservation-area), [listed-building](#listed-building), [protected-land](#protected-land), [article-4](#article-4), [told](#told), [ground-levels](#ground-levels), [trees](#trees), [other-land](#other-land), [adjoining](#adjoining), [photos](#photos), [location-roads](#location-roads), [document](#document), [site](#site), [existing](#existing), [scheme](#scheme), [revision](#revision) |
| [numbers](#numbers) | [issued](#issued), [number](#number) |
| [site](#site) | [house](#house), [built](#built), [side](#side), [plot](#plot), [road](#road), [tree](#tree), [blue-land](#blue-land), [levels](#levels), [location-map](#location-map), [location-site](#location-site) |
| [existing](#existing) | [ground-level](#ground-level), [section](#section), [footprint](#footprint), [walls](#walls), [main-roof](#main-roof), [garage](#garage), [conservatory](#conservatory), [chimney](#chimney), [levels-note](#levels-note), [has](#has), [material](#existing-material), [storey](#storey), [side-extension](#side-extension), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [hip-to-gable](#hip-to-gable), [dormer](#dormer), [rooflights](#rooflights), [look](#look) |
| [scheme](#scheme) | [ground-level](#ground-level), [section](#section), [footprint](#footprint), [walls](#walls), [main-roof](#main-roof), [garage](#garage), [conservatory](#conservatory), [chimney](#chimney), [storey](#storey), [for](#for-application), [applications](#applications), [side-extension](#side-extension), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [hip-to-gable](#hip-to-gable), [dormer](#dormer), [rooflights](#rooflights), [remove](#remove), [remove](#remove-part), [material](#material), [look](#look), [title](#title), [accept](#accept), [retain](#retain) |
| [revision](#revision) | [ground-level](#ground-level), [section](#section), [footprint](#footprint), [walls](#walls), [main-roof](#main-roof), [garage](#garage), [conservatory](#conservatory), [chimney](#chimney), [storey](#storey), [for](#for-application), [applications](#applications), [side-extension](#side-extension), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [hip-to-gable](#hip-to-gable), [dormer](#dormer), [rooflights](#rooflights), [remove](#remove), [remove](#remove-part), [material](#material), [look](#look), [title](#title), [accept](#accept), [retain](#retain) |
| [side](#side) | [party-wall](#party-wall), [boundary](#boundary), [neighbour](#neighbour) |
| [boundary](#boundary) | [front](#front), [rear](#rear), [gap](#gap) |
| [neighbour](#neighbour) | [roof](#neighbour-roof), [type](#neighbour-type), [dormer](#neighbour-dormer), [rear-extension](#neighbour-extension), [house](#neighbour-house), [size](#neighbour-size) |
| [neighbour-extension](#neighbour-extension) | [depth](#depth) |
| [neighbour-house](#neighbour-house) | [front](#front), [rear](#rear), [gap](#gap) |
| [neighbour-size](#neighbour-size) | [ridge](#ridge), [width](#width), [eaves](#eaves) |
| [plot](#plot) | [front](#front), [rear](#rear) |
| [footprint](#footprint) | [width](#width), [depth](#depth) |
| [walls](#walls) | [external](#external), [internal](#internal), [external-type](#external-type), [internal-type](#internal-type) |
| [main-roof](#main-roof) | [ridge](#ridge), [hip-run](#hip-run), [ridge-runs](#ridge-runs), [break-level](#break-level), [break-run](#break-run), [steep-sides](#steep-sides), [overhang](#overhang), [eaves](#eaves) |
| [garage](#garage) | [detached](#detached), [walls](#garage-walls), [walls](#wall-names), [width](#width), [depth](#depth), [roof](#ext-roof) |
| [detached](#detached) | [behind](#behind), [out](#out) |
| [conservatory](#conservatory) | [walls](#wall-names), [from](#from-wall), [width](#width), [depth](#depth), [roof](#ext-roof) |
| [chimney](#chimney) | [top](#chimney-top), [from](#from-wall), [width](#width), [depth](#depth) |
| [storey](#storey) | [floor](#floor), [ceiling](#ceiling), [open-to-roof](#open-to-roof), [room](#room), [remove](#remove-room) |
| [room](#room) | [out](#out), [on](#room-on), [part](#part), [walls](#wall-names), [bay](#bay), [roof](#room-roof), [window](#window), [door](#door), [windows](#room-windows), [opening](#wall-opening), [remove](#remove-opening), [remove](#remove-fixture), [remove](#remove-stair), [remove](#remove-open-to), [from](#from-wall), [stair](#stair), [open-to](#open-to), [fixture](#fixture), [wall](#room-wall), [width](#width), [depth](#depth) |
| [part](#part) | [out](#out), [on](#part-on), [walls](#wall-names), [on](#on-wall), [from](#from-wall), [width](#width), [depth](#depth) |
| [wall-names](#wall-names) | [named-wall](#named-wall) |
| [bay](#bay) | [projection](#projection), [roof](#bay-roof), [sill](#sill), [width](#width), [height](#height) |
| [bay-roof](#bay-roof) | [overhang](#overhang), [eaves](#eaves), [top](#roof-top) |
| [room-roof](#room-roof) | [overhang](#overhang), [eaves](#eaves), [top](#roof-top) |
| [window](#window) | [from](#from-wall), [sill](#sill), [glazing](#glazing), [opening](#opening), [width](#width), [height](#height) |
| [door](#door) | [from](#from-wall), [opens-into](#opens-into), [hinge](#hinge), [type](#door-type), [fire](#door-fire), [width](#width) |
| [wall-opening](#wall-opening) | [from](#from-wall), [width](#width) |
| [stair](#stair) | [on](#on-wall), [rises](#rises), [start](#start), [risers](#risers), [going](#going), [spiral](#spiral), [turn](#stair-turn), [width](#width) |
| [fixture](#fixture) | [out](#out), [on](#on-wall), [from](#from-wall), [size](#fixture-size) |
| [room-wall](#room-wall) | [type](#wall-build), [thickness](#wall-thickness) |
| [applications](#applications) | [suggested-by](#suggested-by), [together](#together), [application](#application-set) |
| [application-set](#application-set) | [for](#set-for), [work](#set-work) |
| [side-extension](#side-extension) | [walls](#wall-names), [storeys](#storeys), [roof](#ext-roof), [floor](#side-floor), [side-space](#side-space) |
| [ext-roof](#ext-roof) | [overhang](#overhang), [eaves](#eaves), [top](#roof-top) |
| [side-floor](#side-floor) | [setback](#setback), [side-space](#side-space) |
| [side-space](#side-space) | [front](#front), [rear](#rear), [gap](#gap) |
| [outbuilding](#outbuilding) | [walls](#garage-walls), [walls](#wall-names), [width](#width), [depth](#depth), [rear-gap](#rear-gap), [front-gap](#front-gap), [left-gap](#left-gap), [right-gap](#right-gap), [roof](#ob-roof), [ground-rise](#ground-rise) |
| [ob-roof](#ob-roof) | [eaves](#eaves), [top](#roof-top) |
| [hard-surface](#hard-surface) | [width](#width), [depth](#depth), [surface](#surface) |
| [rear-extension](#rear-extension) | [walls](#wall-names), [from](#from-wall), [depth](#depth), [storeys](#storeys), [built](#built), [roof](#ext-roof), [width](#ext-width) |
| [front-extension](#front-extension) | [walls](#wall-names), [from](#from-wall), [depth](#depth), [storeys](#storeys), [roof](#ext-roof), [width](#ext-width) |
| [porch](#porch) | [walls](#wall-names), [from](#from-wall), [width](#width), [depth](#depth), [roof](#ext-roof) |
| [dormer](#dormer) | [walls](#wall-names), [from](#from-wall), [width](#width), [height](#height), [set-in-sides](#set-in-sides), [set-up-eaves](#set-up-eaves), [set-down-ridge](#set-down-ridge), [juliet-balcony](#juliet-balcony), [roof](#dormer-roof) |
| [dormer-roof](#dormer-roof) | [eaves](#eaves), [top](#roof-top) |
| [rooflights](#rooflights) | [from](#from-wall), [width](#width), [count](#count), [length](#length), [from-eaves](#from-eaves), [gap](#gap), [slope](#slope) |
| [look](#look) | [floor](#look-floor), [walls](#look-walls), [ceiling](#look-ceiling), [units](#look-units), [worktops](#look-worktops), [lamps](#look-lamps), [furniture](#look-piece), [furniture](#look-no-piece), [furniture](#look-furniture), [light](#look-light) |

## Top level

### dsl

Inside: the top level

```
dsl <version>
```

Example: `dsl 0.2`

- `version`: a version such as `0.2`

### project

Inside: the top level

```
project <name>
```

Example: `project "12 Example Close"`

- `name`: text in quotes

### address

Inside: the top level

The address the drawings carry. The UPRN is the property's national number, there when the homeowner picked their house from a list and confirmed it.

```
address <text> [<property>]
```

Example: `address "Exampleton EX1 2AB"`

- `text`: text in quotes
- `property`: see [uprn-note](#uprn-note-value)

### council

Inside: the top level

```
council <id> <adopted>
```

Example: `council bromley 2024-12-12`

- `id`: a lower-case name
- `adopted`: a date (YYYY-MM-DD)

### front-faces

Inside: the top level

```
front-faces <direction>
```

Example: `front-faces south-east`

- `direction`: one of the [compass](#choices) choices

### tag-counters

Inside: the top level

The drawing numbers (R1, D1, W1), written by the engine at the end of the file: the highest number given so far of each kind, then each thing's number by its name (a room `ground.kitchen`, a window `ground.kitchen.rear.window` or, named, `ground.kitchen.rear.window.garden`). A thing keeps its number through every edit and stage, and a number is never given again, even when its thing goes. To rename something, change its name everywhere, here too.

```
tag-counters rooms <rooms> doors <doors> windows <windows>
```

- `rooms`: a count
- `doors`: a count
- `windows`: a count

### numbers

Inside: the top level

The drawing numbers, written by the engine at the end of the file: the highest number given so far of each kind, then each thing's number by its name. To rename something, change its name everywhere, here too.

```
numbers
```

### issued

Inside: [numbers](#numbers)

```
issued rooms <rooms> doors <doors> windows <windows>
```

- `rooms`: a count
- `doors`: a count
- `windows`: a count

### number

Inside: [numbers](#numbers)

No keyword: do not write `number`; the line starts with the value itself.

```
<name> <tag>
```

- `name`: a path such as `ground.living`
- `tag`: a tag

### alias

Inside: the top level

```
alias <target> <label>
```

Example: `alias first.bedroom-4 "Mia's room"`

- `target`: see [ref](#ref-value)
- `label`: text in quotes

### application

Inside: the top level

```
application <kind>
```

Example: `application householder`

- `kind`: one of `householder`, `larger-home-extension`, `lawful-development-proposed`, `pre-app-advice`

### applicant

Inside: the top level

```
applicant <name>
```

Example: `applicant "A. Example"`

- `name`: text in quotes

### issue

Inside: the top level

The issue printed on every sheet. All sheets move up together.

```
issue <revision> date <date>
```

Example: `issue "P1" date 2026-12-15`

- `revision`: text in quotes
- `date`: a date (YYYY-MM-DD)

### revision-note

Inside: the top level

What changed at each issue, for the revision table on every sheet: one line per revision, oldest first. The current `issue` should have one too.

```
revision-note <revision> date <date> change <change>
```

- `revision`: text in quotes
- `date`: a date (YYYY-MM-DD)
- `change`: text in quotes

### issued-sheet

Inside: the top level

What each sheet looked like when it was issued, written by `plandsl issued` when a set goes to the council. A sheet that has changed since needs a new issue.

```
issued-sheet <sheet> revision <revision> print <print> [<of>]
```

- `sheet`: text in quotes
- `revision`: text in quotes
- `print`: text in quotes
- `of`: see [issued-for](#issued-for-value)

### submit

Inside: the top level

The design chosen to take to the council: one scheme or revision, at most one `submit` line. The app writes it when the homeowner picks one of their options.

```
submit <stage>
```

- `stage`: a lower-case name

### versions-issued

Inside: the top level

The highest option and idea numbers given so far (`option-2`, `idea-3`), written by the app when one is dropped, so a number is never given again.

```
versions-issued options <options> ideas <ideas>
```

- `options`: a count
- `ideas`: a count

### survey-source

Inside: the top level

What the existing drawings are based on, printed on every sheet. Who measured the existing house; the engine words the line on every sheet: owner "" / surveyor "<firm>" / drawings "<which drawings>" / other "<the whole line>"

```
survey-source <by> <text>
```

Example: `survey-source owner ""`

- `by`: one of `owner`, `surveyor`, `drawings`, `other`
- `text`: text in quotes

### pre-app

Inside: the top level

```
pre-app <reference>
```

- `reference`: text in quotes

### precedent

Inside: the top level

An approved scheme nearby that the design follows, cited in the covering letter.

```
precedent <reference> address <address>
```

- `reference`: text in quotes
- `address`: text in quotes

### ownership

Inside: the top level

```
ownership certificate <certificate>
```

Example: `ownership certificate A`

- `certificate`: one of `A`, `B`, `C`, `D`

### biodiversity

Inside: the top level

```
biodiversity-gain <exemption>
```

Example: `biodiversity-gain householder`

- `exemption`: one of `householder`, `de-minimis`, `not-exempt`

### agricultural-holding

Inside: the top level

Facts the council's validation checks rest on, so each is decided by the engine, not ticked by hand. The form's agricultural holding question (asked of every householder form).

```
agricultural-holding <holding>
```

Example: `agricultural-holding no`

- `holding`: one of `yes`, `no`

### flood-zone

Inside: the top level

The flood zone (1, 2 or 3) on the government's flood map for planning.

```
flood-zone <zone> [<read>]
```

Example: `flood-zone 1`

- `zone`: a count
- `read`: see [map-read](#map-read-value)

### conservation-area

Inside: the top level

Designations the route rests on, as the homeowner finds them on the council's map: a conservation area (and which), a listed building, and an area where an Article 4 direction takes away rights to build without planning permission (and which; a council's profile says what each of its directions takes away). These and the flood zone may be read off a map: the engine then writes `found` and the map, for the homeowner to confirm (`confirmed` once they have). Nobody else writes either word: a line in the homeowner's own words has neither.

```
conservation-area <in> [<area>] [<read>]
```

Example: `conservation-area no`

- `in`: one of `yes`, `no`
- `area`: see [area-name](#area-name-value)
- `read`: see [map-read](#map-read-value)

### listed-building

Inside: the top level

```
listed-building <listed> [<read>]
```

Example: `listed-building no`

- `listed`: one of `yes`, `no`
- `read`: see [map-read](#map-read-value)

### protected-land

Inside: the top level

Other land where the rights to build without planning permission are tighter. All but the last are, with conservation areas, the law's "article 2(3) land"; a National Landscape is what it calls an area of outstanding natural beauty. On more than one, the first here that fits.

```
protected-land <kind>
```

Example: `protected-land no`

- `kind`: one of `no`, `national-landscape`, `national-park`, `broads`, `world-heritage-site`, `special-scientific-interest`

### article-4

Inside: the top level

```
article-4 <covered> [<area>] [<read>]
```

Example: `article-4 no`

- `covered`: one of `yes`, `no`
- `area`: see [area-name](#area-name-value)
- `read`: see [map-read](#map-read-value)

### told

Inside: the top level

What the homeowner was told about a question the engine cannot settle, and when: the question's name as the open question gives it, whether the answer was yes, who answered, the date, the design it is about (none: the house, whatever the design), and how to find the reply again. It settles the route in this file only; the council profile never changes.

```
told <question> <answer> by <by> <date> [<for>] [<reference>]
```

- `question`: a lower-case name
- `answer`: one of `yes`, `no`
- `by`: one of `council`, `pre-application`, `expert`
- `date`: a date (YYYY-MM-DD)
- `for`: see [told-for](#told-for-value)
- `reference`: see [told-note](#told-note-value)

### ground-levels

Inside: the top level

Whether the garden is flat, slopes, or changes level in steps (site sections).

```
ground-levels <lie>
```

Example: `ground-levels flat`

- `lie`: one of `flat`, `sloping`, `stepped`

### trees

Inside: the top level

Trees on or next to the plot: none, or some (each then given by `tree`; the engine sees which the works come close to).

```
trees <near>
```

Example: `trees none`

- `near`: one of `none`, `some`

### other-land

Inside: the top level

Other land the applicant owns close to or next to the site (edged blue).

```
other-land <owned>
```

Example: `other-land none`

- `owned`: one of `none`, `owned`

### adjoining

Inside: the top level

The address of each property that adjoins the plot, for prior approval: the law asks for them, those behind the garden included. One line for each side, with `;` between addresses; "none" where no property adjoins (a road or a park).

```
adjoining <at> <address>
```

- `at`: one of `left`, `right`, `rear`, `front`
- `address`: text in quotes

### photos

Inside: the top level

Photographs of the site taken, against the shot list written for you.

```
photos <count>
```

Example: `photos 9`

- `count`: a count

### location-roads

Inside: the top level

Two roads named on the location plan, so the site can be found without doubt.

```
location-roads <first> <second>
```

Example: `location-roads "Example Close" "Sample Road"`

- `first`: text in quotes
- `second`: text in quotes

### document

Inside: the top level

A document someone else prepares, uploaded with the drawings: what it is and who made it, when. The checks ask for one only when the facts call for it (a tree the works come close to; flood zone 2 or 3).

```
document <kind> <detail>
```

- `kind`: one of `tree-survey`, `flood-risk-declaration`, `flood-risk-assessment`, `use-statement`
- `detail`: text in quotes

### site

Inside: the top level

```
site
```

Example: `site {`

### existing

Inside: the top level

```
existing
```

Example: `existing {`

### scheme

Inside: the top level

```
scheme <id> based-on <base>
```

Example: `scheme proposal based-on existing {`

- `id`: a lower-case name
- `base`: a lower-case name

### revision

Inside: the top level

```
revision <id> based-on <base>
```

Example: `revision after-pre-app based-on proposal {`

- `id`: a lower-case name
- `base`: a lower-case name


## Site

### house

Inside: [site](#site)

```
house <form>
```

Example: `house semi-detached`

- `form`: one of `detached`, `semi-detached`, `end-terrace`, `mid-terrace`

### built

Inside: [site](#site)

Roughly when the house was built (a year; a decade is enough). Houses of an age usually have things people forget to mention, such as a chimney breast: see knowledge/house-components.list.

```
built <year>
```

- `year`: a count

### side

Inside: [site](#site)

Each side of the plot: joined to next door, or a gap to the boundary.

```
side <side>
```

Example: `side right {`

- `side`: one of `left`, `right`

### party-wall

Inside: [side](#side)

```
party-wall
```

Example: `party-wall`

### boundary

Inside: [side](#side)

```
boundary
```

Example: `boundary { front 2600; rear 2400 }`

### front

Inside: [boundary](#boundary), [neighbour-house](#neighbour-house), [side-space](#side-space), [plot](#plot)

```
front <front>
```

Example: `boundary { front 2600; rear 2400 }`

- `front`: millimetres
  - in `boundary`: *must*: "How far is the side wall of the main house from the side boundary, at the front?" Side-space rules measure from the side wall to the boundary. Preview: `1000`.
  - in `neighbour-house`: *default*: "Where is next door's front wall compared with yours?" Next door's outline is drawn on the plans. Default `0`.
  - in `side-space`: *must*: "How far will the side wall be from the boundary at the front?" Many councils set a minimum side space for two-storey extensions. Preview: `1000`.
  - in `plot`: *must*: "How far is it from your front wall to the front boundary at the road?" The block plan shows the whole plot, edged red. Preview: `6000`.

### rear

Inside: [boundary](#boundary), [neighbour-house](#neighbour-house), [side-space](#side-space), [plot](#plot)

```
rear <rear>
```

Example: `boundary { front 2600; rear 2400 }`

- `rear`: millimetres
  - in `boundary`: *must*: "And at the rear?" Side-space rules measure from the side wall to the boundary, along its whole length. Preview: same as `front`.
  - in `neighbour-house`: *default*: "Where is next door's rear wall compared with yours?" Next door's outline is drawn on the plans. Default `0`.
  - in `side-space`: *must*: "And at the rear?" Side space is measured along the whole flank wall. Preview: `1000`.
  - in `plot`: *must*: "How far is it from your back wall to the rear boundary of the garden?" The block plan shows the whole plot, edged red, and the garden left after the works. Preview: `10000`.

### neighbour

Inside: [side](#side)

Next door on this side, and what is known about it.

```
neighbour <neighbour>
```

Example: `neighbour "14" {`

- `neighbour`: text in quotes

### neighbour-roof

Inside: [neighbour](#neighbour)

```
roof <roof>
```

Example: `roof hip`

- `roof`: one of `hip`, `gable`, `half-hip`, `mansard`, `flat`

### neighbour-type

Inside: [neighbour](#neighbour)

```
type <form>
```

- `form`: one of `detached`, `semi-detached`, `end-terrace`, `mid-terrace`

### neighbour-dormer

Inside: [neighbour](#neighbour)

```
dormer <present>
```

Example: `dormer no`

- `present`: one of `yes`, `no`

### neighbour-extension

Inside: [neighbour](#neighbour)

```
rear-extension
```

Example: `rear-extension { depth 3000 }`

### neighbour-house

Inside: [neighbour](#neighbour)

Where next door stands: its front wall this far forward of ours (negative: set back), its rear wall this far behind ours, its side wall this far past the boundary.

```
house
```

Example: `house { front 0; rear 0; gap 1000 }`

### gap

Inside: [neighbour-house](#neighbour-house), [boundary](#boundary), [side-space](#side-space)

In `boundary` and `side-space`, one gap for both ends (front and rear are the same).

```
gap <gap>
```

Example: `house { front 0; rear 0; gap 1000 }`

- `gap`: millimetres
  - in `neighbour-house`: *default*: "How far is next door's side wall from the boundary?" Next door's outline is drawn on the plans. Default `1000`.

### neighbour-size

Inside: [neighbour](#neighbour)

Next door's front as seen from the street: width, and eaves and ridge levels on our ground-floor datum. Drawn on the street scene.

```
size
```

Example: `size { width 6300; eaves 5200; ridge 8100 }`

### plot

Inside: [site](#site)

How far the plot runs past the house: front wall to the front boundary at the road, and rear wall to the rear boundary. Drawn on the block plan.

```
plot
```

Example: `plot { front 6500; rear 14000 }`

### road

Inside: [site](#site)

The road the plot fronts, named on the block plan.

```
road <name>
```

Example: `road "Example Close"`

- `name`: text in quotes

### tree

Inside: [site](#site)

A tree on or next to the plot: how far behind the rear wall (or in front of the front wall), how far from the house's left wall (negative: past it, as in next door's garden), and its crown spread. With its stem diameter, the root protection area (12 times the stem, BS 5837) is used to see if the works come close; without, the crown.

```
tree <place> <distance> from-left <from-left> spread <spread> [<stem>]
```

- `place`: one of `behind`, `in-front`
- `distance`: millimetres
- `from-left`: millimetres
- `spread`: millimetres
- `stem`: see [tree-stem](#tree-stem-value)

### blue-land

Inside: [site](#site)

Other land the applicant owns beside the plot, edged blue: which side and how far it runs out from the plot's edge.

```
blue-land <edge> <width>
```

- `edge`: one of `left`, `right`, `rear`, `front`
- `width`: millimetres

### levels

Inside: [site](#site)

The ground at the front and rear boundaries, up (or down, minus) from the ground at the house, for site sections on sloping or stepped ground.

```
levels front <front> rear <rear>
```

- `front`: millimetres
- `rear`: millimetres

### location-map

Inside: [site](#site)

The location plan's map: a PNG or JPEG of a licensed Ordnance Survey map, bought by the user and uploaded, or bought through the app. `across` is the ground the whole image shows from its left edge to its right (an A4 landscape map at 1:1250 shows 371250). The copyright line, with the licence number, is printed with the map, as the licence requires.

```
location-map <file> across <across> copyright <copyright>
```

Example: `location-map "example-close-map.png" across 371250 copyright "Sample map of a made-up street. Not a licensed map."`

- `file`: text in quotes
- `across`: millimetres
- `copyright`: text in quotes

### location-site

Inside: [site](#site)

Where the house is on that map: its front left corner, in mm of ground from the map's left and top edges, and the direction its front faces, in degrees clockwise from the map's north (up). The red line follows from the plot.

```
location-site x <x> y <y> facing <facing>
```

Example: `location-site x 185000 y 135000 facing 135`

- `x`: millimetres
- `y`: millimetres
- `facing`: a count


## The house

### ground-level

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
ground-level <level>
```

Example: `ground-level -150`

- `level`: millimetres

### section

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

Where the section is cut: front to back through the middle of a room (from side to side where the loft's dormer faces the left or the right).

```
section through <room>
```

- `room`: a path such as `ground.living`

### footprint

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
footprint
```

Example: `footprint { width 6165; depth 8200 }`

### walls

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
walls
```

### external

Inside: [walls](#walls)

```
external <external>
```

- `external`: millimetres
  - in `walls`: *default*: "How thick are the outside walls?" Drawn on the plans; most cavity walls are about 280. Default `280`.

### internal

Inside: [walls](#walls)

```
internal <internal>
```

- `internal`: millimetres
  - in `walls`: *default*: "How thick are the inside walls?" Drawn on the plans. Default `100`.

### external-type

Inside: [walls](#walls)

How the main house's walls are built, when known.

```
external-type <build>
```

- `build`: one of `cavity`, `solid-brick`, `stone`, `timber-frame`

### internal-type

Inside: [walls](#walls)

```
internal-type <build>
```

- `build`: one of `stud`, `brick`, `block`

### main-roof

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
main-roof [<form>]
```

Example: `main-roof hip { eaves 5300; ridge 8100 }`

- `form`: one of `hip`, `gable`, `half-hip`, `mansard`, `flat`

### ridge

Inside: [main-roof](#main-roof), [neighbour-size](#neighbour-size)

```
ridge <ridge>
```

Example: `size { width 6300; eaves 5200; ridge 8100 }`

- `ridge`: millimetres
  - in `main-roof`: *must*: "How high is the ridge above the ground floor?" Sets the roof height. If unsure, measure in the loft from the top of the ceiling joists to the underside of the ridge, and add the eaves height. Preview: `8000`.
  - in `neighbour-size`: *must*: "How high is next door's ridge?" Next door's outline on the street scene. Preview: `8000`.

### hip-run

Inside: [main-roof](#main-roof)

How far in from the end wall the ridge starts on a hipped end.

```
hip-run <run>
```

- `run`: millimetres

### ridge-runs

Inside: [main-roof](#main-roof)

Which way the ridge runs: side to side (left out) or front to back.

```
ridge-runs <runs>
```

- `runs`: one of `side-to-side`, `front-to-back`

### break-level

Inside: [main-roof](#main-roof)

A mansard's steep lower slope ends at this level, this far in from the wall (flat); its top is flat where `ridge` is the same level.

```
break-level <level>
```

- `level`: millimetres

### break-run

Inside: [main-roof](#main-roof)

```
break-run <run>
```

- `run`: millimetres

### steep-sides

Inside: [main-roof](#main-roof)

The steep slopes are on the two long sides, or all round.

```
steep-sides <sides>
```

- `sides`: one of `two`, `all-round`

### overhang

Inside: [main-roof](#main-roof), [bay-roof](#bay-roof), [room-roof](#room-roof), [ext-roof](#ext-roof)

```
overhang <overhang>
```

- `overhang`: millimetres

### garage

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

A garage against the house's side wall from the front back, unless `detached`. One within the house (under a bedroom, say) is not this but a room with a garage door: `room garage { width 2700; depth 5000; on wall A; from wall D 0; door on wall D { width 2300; from wall A 200; type garage } }`.

```
garage [<side>]
```

Example: `garage left { width 2400; depth 5000 }`

- `side`: one of `left`, `right`

### detached

Inside: [garage](#garage)

```
detached
```

### behind

Inside: [detached](#detached)

```
behind <behind>
```

- `behind`: millimetres

### out

Inside: [detached](#detached), [fixture](#fixture), [room](#room), [part](#part)

```
out <out>
```

- `out`: millimetres

### garage-walls

Inside: [garage](#garage), [outbuilding](#outbuilding)

Its walls' thickness, when not the house's: 100 for single-skin brick.

```
walls <wall>
```

- `wall`: millimetres

### conservatory

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
conservatory
```

### chimney

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
chimney [<side>] [<opening-name>]
```

Example: `chimney right`

- `side`: one of `left`, `right`, `middle`

### chimney-top

Inside: [chimney](#chimney)

With several, one on each side goes by its side (`chimney left`, `chimney right`); any other has a name after it (`chimney left kitchen`), and `change` and `remove` say which one by its side or its name. `from wall B 3700`: from the house's rear wall (or `wall D`, its front) to the nearer side of the stack; left out, it stands in the middle of the ridge. `chimney middle` stands between the sides of the house, `from wall A 2400` from its left wall (or `wall C`, its right) to the nearer side of the stack.

```
top <top>
```

- `top`: millimetres

### levels-note

Inside: [existing](#existing)

A note on the existing elevations, e.g. where the survey's levels disagree with the levels used on the proposed drawings.

```
levels-note <text>
```

- `text`: text in quotes

### has

Inside: [existing](#existing)

Whether the house has something houses of its age usually have, from the catalogue in knowledge/house-components.list (`plandsl components`), when it is not drawn: `has chimney-breast no`, `has public-sewer yes`.

```
has <feature> <present>
```

- `feature`: a lower-case name
- `present`: one of `yes`, `no`

### existing-material

Inside: [existing](#existing)

What the house is built of now, part by part: `match` in a scheme takes its wording from here, and the existing drawings' notes list it (`material walls "red brick"`). `assumed` after the words: read from a photo, for the homeowner to confirm.

```
material <element> [<opening-name>] <text> [<read>]
```

- `element`: one of the [material-element](#choices) choices
- `text`: text in quotes
- `read`: see [material-read](#material-read-value)

### storey

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

A floor of the house and the rooms on it.

```
storey <storey>
```

Example: `storey ground {`

- `storey`: one of `ground`, `first`, `second`, `loft`

### floor

Inside: [storey](#storey)

```
floor <floor>
```

Example: `floor 0`

- `floor`: millimetres
  - in `storey`: *must*: "How high is the {storey} floor above the ground floor?" Every level on the elevations and the section comes from it. Preview: `2700`.

### ceiling

Inside: [storey](#storey)

```
ceiling <ceiling>
```

Example: `ceiling 2500`

- `ceiling`: millimetres
  - in `storey`: *must*: "How high are the ceilings on the {storey} floor?" Shown on the existing plans and used for the section. Preview: `2400`.

### open-to-roof

Inside: [storey](#storey)

Whether its rooms are open to the roof, with no flat ceiling; the ceiling given is then the highest point. Only needed where that height is up in the roof.

```
open-to-roof <open>
```

- `open`: one of `yes`, `no`
  - in `storey`: *optional*: "Are the rooms on the {storey} floor open to the roof, with no flat ceiling over them?" The height given for the ceiling is above the walls, up in the roof. If the rooms are not open to it, the height was probably measured from the ground floor.

### room

Inside: [storey](#storey)

```
room <name>
```

Example: `room hall {`

- `name`: a lower-case name

### remove-room

Inside: [storey](#storey)

In a scheme: a room taken out, with everything in it: `remove room study`.

```
remove room <name>
```

- `name`: a lower-case name

### room-on

Inside: [room](#room)

The wall it stands on, and (`from wall`) the wall its distance along is measured from. Every wall has one name in the whole house: A, B, C and D are the house's own left, rear, right and front walls; a wall that an extension or a room adds is named where it is made, in `walls { ... }`. A room goes inside an outside wall, and on the far side of a wall another room made; the two walls named must meet at a corner. Where two things have a side on each wall (a wall four rooms meet at), the first written is meant; `beside` names another: `on wall F beside ground.living`.

```
on wall <letter> [<beside>]
```

Example: `on wall A`

- `letter`: nothing
- `beside`: see [beside](#beside-value)

### part

Inside: [room](#room)

Another rectangle of the same room, e.g. the short leg of an L, placed as a room is: on a wall of the room as it stands without it, or of another room. part { width 1400; depth 2500; on wall K; from wall C 0 }

```
part
```

### part-on

Inside: [part](#part)

A part on another room's wall, where the walls alone do not say whose: `on wall F beside ground.living`.

```
on wall <letter> <by> <other>
```

- `letter`: nothing
- `by`: one of `beside`, `of`
- `other`: a path such as `ground.living`

### wall-names

Inside: [room](#room), [part](#part), [side-extension](#side-extension), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [conservatory](#conservatory), [dormer](#dormer), [garage](#garage), [outbuilding](#outbuilding)

The names of the walls this room, part or extension adds, by the side of it they are: `walls { rear K; right L }`. A wall that is there already (the house's, an extension's, another room's, or one in line with it) keeps the name it has: name only new walls. A name is capital letters (K, AB) and is used once in the file; a wall left without one cannot have anything put on it or measured from it.

```
walls
```

Example: `walls { right E; rear F }`

### named-wall

Inside: [wall-names](#wall-names)

No keyword: do not write `named-wall`; the line starts with the value itself.

```
<side> <name>
```

Example: `walls { right E; rear F }`

- `side`: one of `left`, `right`, `front`, `rear`
- `name`: nothing

### on-wall

Inside: [part](#part), [fixture](#fixture), [stair](#stair)

```
on wall <letter>
```

Example: `fixture bath { size 1700 x 700; on wall B; from wall A 0 }`

- `letter`: nothing

### bay

Inside: [room](#room)

```
bay [<shape>]
```

Example: `bay curved { width 2400; projection 600 }`

- `shape`: one of `curved`, `angled`, `square`

### projection

Inside: [bay](#bay)

```
projection <projection>
```

Example: `bay curved { width 2400; projection 600 }`

- `projection`: millimetres
  - in `bay`: *must*: "How far does the bay in the {room} stick out?" Drawn on the plans and elevations. Preview: `600`.

### bay-roof

Inside: [bay](#bay)

```
roof [<form>]
```

- `form`: one of `flat`, `gable`, `hip`, `lean-to`

### room-roof

Inside: [room](#room)

A roof over a room outside the house, such as a porch.

```
roof [<form>]
```

- `form`: one of `flat`, `gable`, `hip`, `lean-to`

### window

Inside: [room](#room)

A window in this room's wall; a second one on the same wall takes a name after the wall: `window on wall B garden { ... }`.

```
window on wall <letter> [<opening-name>]
```

Example: `window on wall D {`

- `letter`: nothing

### door

Inside: [room](#room)

```
door on wall <letter> [<opening-name>]
```

Example: `door on wall D { width 900; from wall A 450; opens-into ground.hall; hinge left }`

- `letter`: nothing

### room-windows

Inside: [room](#room)

This room really has no window, glazed door or rooflight (a study in the middle of the house), so it is not asked about or warned of: `windows none`.

```
windows none
```

### wall-opening

Inside: [room](#room)

A doorless opening in this room's wall: a gap with no leaf, joining the rooms on either side (`width` and `from wall` inside).

```
opening on wall <letter> [<opening-name>]
```

- `letter`: nothing

### remove-opening

Inside: [room](#room)

In a scheme: this room's window, door or opening on that wall comes out, found by its name (none for the wall's unnamed one): `remove window on wall B garden`.

```
remove <kind> on wall <letter> [<opening-name>]
```

Example: `room kitchen { remove window on wall B }`

- `kind`: one of `window`, `door`, `opening`
- `letter`: nothing

### remove-fixture

Inside: [room](#room)

In a scheme: a fitting, the stair, or an open-plan join taken out of this room: `remove fixture basin-2`, `remove stair`, `remove open-to ground.dining`.

```
remove fixture <name>
```

- `name`: a lower-case name

### remove-stair

Inside: [room](#room)

```
remove stair
```

### remove-open-to

Inside: [room](#room)

```
remove open-to <other>
```

- `other`: a path such as `ground.living`

### from-wall

Inside: [room](#room), [part](#part), [window](#window), [door](#door), [wall-opening](#wall-opening), [fixture](#fixture), [porch](#porch), [front-extension](#front-extension), [rear-extension](#rear-extension), [conservatory](#conservatory), [dormer](#dormer), [rooflights](#rooflights), [chimney](#chimney)

How far along its wall a thing starts, from a wall that meets it, on either side of it: a kitchen's door to the hall may be measured from the hall's side wall.

```
from wall <letter> <offset>
```

Example: `from wall D 0`

- `letter`: nothing
- `offset`: millimetres
  - in `window`: *must*: "Where along the wall is this window?" Drawn on the plans and elevations. Preview: `500`.
  - in `door`: *must*: "Where along the wall is this door?" Drawn on the plans. Preview: `200`.
  - in `wall-opening`: *must*: "Where along the wall is this opening?" Drawn on the plans. Preview: `500`.
  - in `fixture`: *default*: "Where along the wall is the {fixture}?" Drawn on the plans. Preview: `100`.
  - in `porch`: *must*: "Where along the front is the porch?" Drawn on the plans and front elevation. Preview: `1000`.
  - in `dormer`: *must*: "How far along the roof will the dormer start?" Drawn on the elevations and the roof plan. Preview: `500`.
  - in `rooflights`: *must*: "How far along the roof does the first rooflight start?" Drawn on the roof plan and elevations. Preview: `1000`.
  - in `chimney`: *must*: "How far is the chimney stack from the rear (or front) wall of the house?" Drawn on the roof plan and the side elevation. Without it the stack is drawn in the middle of the ridge. Preview: `4000`.

### sill

Inside: [window](#window), [bay](#bay)

```
sill <sill>
```

Example: `sill 800`

- `sill`: millimetres
  - in `window`: *must*: "How high is its sill above the floor?" Drawn on the elevations. Preview: `900`.

### glazing

Inside: [window](#window)

```
glazing <glazing>
```

Example: `glazing clear`

- `glazing`: one of `clear`, `obscure`
  - in `window`: *default*: "Is this window clear or obscure glass?" Windows facing a neighbour are usually required to be obscure. Default `clear`.

### opening

Inside: [window](#window)

```
opening <opening>
```

Example: `opening openable`

- `opening`: see [opening](#opening-value)
  - in `window`: *default*: "Does this window open?" Windows facing a neighbour are usually required to be fixed below 1.7 m. Default `openable`.

### opens-into

Inside: [door](#door)

The room the door swings into when it is opened, whichever room it is written in, or `outside`: a hall door to the kitchen that opens into the kitchen is `opens-into ground.kitchen`. Left out for a sliding door and a garage door (up-and-over, roller or sectional); a pair of side-hung garage doors is `type garage; opens-into outside`.

```
opens-into <into>
```

Example: `door on wall D { width 900; from wall A 450; opens-into ground.hall; hinge left }`

- `into`: see [door-into](#door-into-value)
  - in `door`: *default*: "Which room does the door open into?" Drawn on the plans. Default `{room}`.

### hinge

Inside: [door](#door)

Left out for a sliding door, French doors (hinged at both sides) and a garage door.

```
hinge <hinge>
```

Example: `door on wall D { width 900; from wall A 450; opens-into ground.hall; hinge left }`

- `hinge`: one of `left`, `right`, `front`, `rear`
  - in `door`: *default*: "Which side is it hinged?" Drawn on the plans. Default `left`.

### door-type

Inside: [door](#door)

```
type <style>
```

Example: `door on wall B { type french; width 1600; from wall M 3000; opens-into ground.family; hinge left }`

- `style`: one of `single`, `french`, `bifold`, `sliding`, `garage`
  - in `door`: *default*: "What kind of door is it?" Drawn on the plans and elevations. Default `single`.

### door-fire

Inside: [door](#door)

A fire door, by its rating: `fire fd20`, at the head of a loft stair for one.

```
fire <rating>
```

- `rating`: one of `fd20`, `fd30`, `fd60`
  - in `door`: *optional*: "What fire rating does this door have?" A loft conversion usually needs fire doors onto the stairs; the plan names them.

### stair

Inside: [room](#room)

```
stair
```

Example: `stair { width 900; rises front-to-rear; start 950 }`

### rises

Inside: [stair](#stair)

```
rises <direction>
```

Example: `stair { width 900; rises front-to-rear; start 950 }`

- `direction`: one of `front-to-rear`, `rear-to-front`, `left-to-right`, `right-to-left`
  - in `stair`: *must*: "Which way does the stair go up?" Drawn on the plans.

### start

Inside: [stair](#stair)

The wall the flight runs along is its `on wall` (the left one, or the front one for a flight rising across the room, unless said); the gap before its first step.

```
start <start>
```

Example: `stair { width 900; rises front-to-rear; start 950 }`

- `start`: millimetres
  - in `stair`: *must*: "How far is the first step of the stairs from the wall you start from?" It fixes where the stairs stand on the plans, and how much room there is at the bottom. Preview: `900`.

### risers

Inside: [stair](#stair)

Its steps as they are: how many, counting the last one up onto the floor above, and how deep each is from nosing to nosing. Left out, the stair is drawn with the fewest steps and the shortest run a new one may have.

```
risers <risers>
```

- `risers`: a count
  - in `stair`: *optional*: "How many steps does the stair have?" It sets how long and how steep the stair is drawn; until you say, we draw it as steep as a new one may be. Preview: `13`.

### going

Inside: [stair](#stair)

```
going <going>
```

- `going`: millimetres
  - in `stair`: *optional*: "How deep is each step?" It sets how long the stair is drawn. Preview: `220`.

### spiral

Inside: [stair](#stair)

A spiral stair, `width` across.

```
spiral <turning>
```

- `turning`: one of `clockwise`, `anticlockwise`
  - in `stair`: *must*: "Going up the spiral stairs, which way do you turn?" Drawn on the plans.

### stair-turn

Inside: [stair](#stair)

Where it turns, in treads from the bottom or in mm along the flight from the first step (rounded down to whole treads), and which way going up: `turn left landing after 4`, `turn right winders 3 after 10`, `turn left half-landing after 7` (a dog-leg), `turn left landing at 900`. `turn right curve 6 radius 600 after 3` sweeps round on six tapered treads, the inside edge 600 from the middle of the curve; two in a row make a half turn: `turn right curve 6 radius 600 after 0; turn right curve 6 radius 600 after 6`.

```
turn <hand> <turn> <turn-place>
```

- `hand`: one of `left`, `right`
- `turn`: see [turn-kind](#turn-kind-value)

### open-to

Inside: [room](#room)

No wall between this room and another, e.g. open-plan kitchen and dining.

```
open-to <other>
```

- `other`: a path such as `ground.living`

### fixture

Inside: [room](#room)

A bath, shower and so on; a second of a kind takes a name: `fixture basin basin-2`. Kitchen: `fixture worktop` (a run of base units), `sink`, `hob` and `dishwasher` in a run, `oven` and `fridge` (tall units), `island`. A run that turns a corner (an L or a C) is a worktop on each wall, meeting in the corner: `fixture worktop { size 3000 x 600; on wall B; from wall C 0 }` and `fixture worktop worktop-2 { size 2400 x 600; on wall C; from wall B 0 }`. They are drawn as one run, and each is measured clear of the corner. `out 1100` stands a fitting that far clear of its wall; an island stands 1000 out unless it says.

```
fixture <kind> [<name>]
```

Example: `fixture bath { size 1700 x 700; on wall B; from wall A 0 }`

- `kind`: one of the [fixture-kind](#choices) choices
- `name`: see [fixture-name](#fixture-name-value)

### fixture-size

Inside: [fixture](#fixture)

Its size (along the wall x out from it), the wall it is on, and how far it is from a wall that meets that one: fixture wc { size 400 x 700; on wall D; from wall A 380 }

```
size <width> x <depth>
```

Example: `fixture bath { size 1700 x 700; on wall B; from wall A 0 }`

- `width`: millimetres
  - in `fixture`: *default*: "How wide is the {fixture}?" Standard sizes are used unless you say otherwise. Preview: `700`.
- `depth`: millimetres
  - in `fixture`: *default*: "How deep is the {fixture}?" Standard sizes are used unless you say otherwise. Preview: `700`.

### room-wall

Inside: [room](#room)

One wall of a room that differs from the `walls` line: `wall C { type brick; thickness 270 }`. A room placed against it stands that far away.

```
wall <letter>
```

- `letter`: nothing

### wall-build

Inside: [room-wall](#room-wall)

```
type <build>
```

- `build`: one of `cavity`, `solid-brick`, `stone`, `timber-frame`, `stud`, `brick`, `block`

### wall-thickness

Inside: [room-wall](#room-wall)

```
thickness <thickness>
```

- `thickness`: millimetres

### width

Inside: [footprint](#footprint), [garage](#garage), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [conservatory](#conservatory), [chimney](#chimney), [room](#room), [part](#part), [bay](#bay), [window](#window), [door](#door), [wall-opening](#wall-opening), [stair](#stair), [porch](#porch), [dormer](#dormer), [rooflights](#rooflights), [neighbour-size](#neighbour-size)

```
width <width>
```

Example: `size { width 6300; eaves 5200; ridge 8100 }`

- `width`: millimetres
  - in `footprint`: *must*: "How wide is the main house, outside wall to outside wall (to the middle of a wall shared with next door)?" Every drawing is built on the house's outline. Preview: `6000`.
  - in `garage`: *must*: "How wide is the garage?" Shown on the existing plans and the block plan. Preview: `2500`.
  - in `outbuilding`: *must*: "How wide is the outbuilding, across the garden?" Drawn on the plans, elevations and block plan. Preview: `4000`.
  - in `hard-surface`: *must*: "How wide is the paved area, across the garden?" Shown on the block plan; in front of the house its size decides whether it needs planning permission. Preview: `5000`.
  - in `conservatory`: *must*: "How wide is the conservatory?" Drawn on the existing plans and elevations. Preview: `3000`.
  - in `room`: *must*: "How wide is the {room}?" Room sizes are drawn and dimensioned on the plans. Preview: `3000`.
  - in `part`: *must*: "How wide is this part of the {room}?" Drawn on the plans. Preview: `2000`.
  - in `bay`: *must*: "How wide is the bay in the {room}?" Drawn on the plans and elevations. Preview: `2000`.
  - in `window`: *must*: "How wide is this window in the {room}?" Drawn on the plans and elevations. Preview: `1200`.
  - in `door`: *must*: "How wide is this door?" Drawn on the plans. Preview: `800`.
  - in `wall-opening`: *must*: "How wide is this opening in the {room}?" Drawn on the plans. Preview: `1200`.
  - in `stair`: *must*: "How wide is the stair?" Drawn on the plans. Preview: `850`.
  - in `porch`: *must*: "How wide is the porch?" Drawn on the plans and front elevation. Preview: `2000`.
  - in `dormer`: *must*: "How wide will the dormer be?" Officers judge a dormer by how much of the roof it fills. Preview: `4000`.
  - in `neighbour-size`: *must*: "How wide is next door's house, from the street?" Next door is drawn in outline on the street scene, beside your house. Preview: `6000`.

### depth

Inside: [footprint](#footprint), [garage](#garage), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [conservatory](#conservatory), [chimney](#chimney), [room](#room), [part](#part), [porch](#porch), [rear-extension](#rear-extension), [front-extension](#front-extension), [neighbour-extension](#neighbour-extension)

```
depth <depth>
```

Example: `rear-extension { depth 3000 }`

- `depth`: millimetres
  - in `footprint`: *must*: "How deep is the main house, front to back?" Every drawing is built on the house's outline. Preview: `8000`.
  - in `garage`: *must*: "How deep is the garage?" Shown on the existing plans and the block plan. Preview: `5000`.
  - in `outbuilding`: *must*: "How deep is the outbuilding, front to back?" Drawn on the plans, elevations and block plan. Preview: `3000`.
  - in `hard-surface`: *must*: "How deep is the paved area, from the house towards the street?" Shown on the block plan. Preview: `5000`.
  - in `conservatory`: *must*: "How far does the conservatory come out from the house?" Drawn on the existing plans and elevations. Preview: `3000`.
  - in `room`: *must*: "How deep is the {room}?" Room sizes are drawn and dimensioned on the plans. Preview: `3500`.
  - in `part`: *must*: "How deep is this part of the {room}?" Drawn on the plans. Preview: `2000`.
  - in `porch`: *must*: "How far does the porch come out?" Drawn on the plans and front elevation. Preview: `1200`.
  - in `rear-extension`: *must*: "How far will the rear extension come out?" Depth is the main thing officers judge for neighbours' light and outlook. Preview: `3000`.
  - in `front-extension`: *must*: "How far will the front extension come out?" Officers judge how far it comes forward of the houses either side. Preview: `1500`.
  - in `neighbour-extension`: *must*: "How far does next door's rear extension come out?" Officers compare your rear extension's depth with it. Preview: `3000`.

### height

Inside: [window](#window), [dormer](#dormer), [bay](#bay)

```
height <height>
```

Example: `height 1500`

- `height`: millimetres
  - in `window`: *must*: "How tall is this window in the {room}?" Drawn on the elevations. Preview: `1200`.
  - in `dormer`: *must*: "How tall will the dormer be, from where it meets the roof to its top?" Drawn on the elevations and the section. Preview: `2300`.

### eaves

Inside: [main-roof](#main-roof), [bay-roof](#bay-roof), [room-roof](#room-roof), [ext-roof](#ext-roof), [ob-roof](#ob-roof), [dormer-roof](#dormer-roof), [neighbour-size](#neighbour-size)

```
eaves <eaves>
```

Example: `size { width 6300; eaves 5200; ridge 8100 }`

- `eaves`: millimetres
  - in `main-roof`: *must*: "How high are the eaves (the lowest edge of the roof) above the ground floor?" Sets the roof on every elevation; extension eaves usually match it. Preview: `5300`.
  - in `ext-roof`: *must*: "How high are the eaves of the {part} roof?" Shown with level marks on the elevations and section. Preview: `2500`.
  - in `dormer-roof`: *must*: "How high are the eaves of the {part} roof?" Shown with level marks on the elevations and section. Preview: `2500`.
  - in `neighbour-size`: *must*: "How high are next door's eaves (the lowest edge of the roof)?" Next door's outline on the street scene. Preview: `5000`.

### roof-top

Inside: [bay-roof](#bay-roof), [room-roof](#room-roof), [ext-roof](#ext-roof), [ob-roof](#ob-roof), [dormer-roof](#dormer-roof)

```
top <top>
```

Example: `roof flat { eaves 3000; top 3000 assumed }`

- `top`: millimetres
  - in `ext-roof`: *must*: "How high is the top of the {part} roof?" Shown with level marks; officers expect it below the main ridge. Preview: `3500`.
  - in `dormer-roof`: *must*: "How high is the top of the {part} roof?" Shown with level marks; officers expect it below the main ridge. Preview: `3500`.


## Changes

### for-application

Inside: [scheme](#scheme), [revision](#revision)

Which application this scheme is drawn for, when one house has two (a householder application and a lawful development certificate). A revision keeps its scheme's. Without it, the top-level `application` applies.

```
for <kind>
```

- `kind`: one of `householder`, `larger-home-extension`, `lawful-development-proposed`, `pre-app-advice`

### applications

Inside: [scheme](#scheme), [revision](#revision)

A design sent to the council as more than one application, in the order they are built: each says what it is for and which of the design's works are in it. applications { application loft { for lawful-development-proposed; work loft } application extension { for householder; work side-extension; work rear-extension } } Each is drawn and checked by itself, showing only its own works: its stage is the design's name and its own, `proposal/loft`. A revision keeps its scheme's split unless it gives its own, which then replaces the whole of it.

```
applications
```

### suggested-by

Inside: [applications](#applications)

Who suggested the split: the engine, a professional or the homeowner.

```
suggested-by <who>
```

- `who`: one of `platform`, `professional`, `homeowner`

### together

Inside: [applications](#applications)

Everything in one application, where the design this one is based on is split.

```
together
```

### application-set

Inside: [applications](#applications)

```
application <id>
```

- `id`: a lower-case name

### set-for

Inside: [application-set](#application-set)

```
for <kind>
```

- `kind`: one of `householder`, `larger-home-extension`, `lawful-development-proposed`, `pre-app-advice`

### set-work

Inside: [application-set](#application-set)

```
work <work>
```

- `work`: see [work-name](#work-name-value)

### side-extension

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

In a revision, `change side-extension { … }` changes the one it inherits.

```
side-extension [<side>]
```

Example: `side-extension left {`

- `side`: one of `left`, `right`

### storeys

Inside: [side-extension](#side-extension), [rear-extension](#rear-extension), [front-extension](#front-extension)

```
storeys <storeys>
```

Example: `storeys 2`

- `storeys`: a count
  - in `side-extension`: *must*: "How many storeys is the side extension?" Two-storey side extensions have stricter rules. Preview: `1`.
  - in `rear-extension`: *must*: "How many storeys is the rear extension?" Drawn on every proposed sheet. Preview: `1`.
  - in `front-extension`: *must*: "How many storeys is the front extension?" Drawn on every proposed sheet. Preview: `1`.

### built

Inside: [rear-extension](#rear-extension)

Whether the back part was built with the house or added later (an extension).

```
built <when>
```

- `when`: one of `with-house`, `later`

### ext-roof

Inside: [side-extension](#side-extension), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [conservatory](#conservatory), [garage](#garage)

```
roof [<form>]
```

Example: `roof hip`

- `form`: one of `flat`, `lean-to`, `pitched`, `hip`, `gable`, `continue-main`

### side-floor

Inside: [side-extension](#side-extension)

One floor of a side extension: how far back from the front wall it starts, and the gap from its side wall to the boundary. A gap written in the extension itself is the gap of each floor that does not give its own.

```
floor <storey>
```

Example: `floor ground {`

- `storey`: one of `ground`, `first`, `second`, `loft`

### setback

Inside: [side-floor](#side-floor)

```
setback <setback>
```

Example: `setback 0`

- `setback`: millimetres
  - in `side-floor`: *must*: "How far back from the front wall does the {storey} floor of the side extension start?" Councils usually expect the upper floor of a side extension to be set back. Preview: `1000`.

### side-space

Inside: [side-extension](#side-extension), [side-floor](#side-floor)

```
side-space
```

Example: `side-space { gap 1000 }`

### outbuilding

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

A building in the garden standing apart from the house: a shed, garden room or home office, placed by its gaps to the rear boundary and one side boundary. Its roof heights are above the ground it stands on. There can be several: each after the first has a name (`outbuilding shed { ... }`), so adding one never renames another, and `change outbuilding shed`, `remove outbuilding shed` and `rooflights outbuilding shed` find it by that name.

```
outbuilding [<opening-name>]
```

### rear-gap

Inside: [outbuilding](#outbuilding)

```
rear-gap <rear>
```

- `rear`: millimetres

### front-gap

Inside: [outbuilding](#outbuilding)

In the front garden: its gap from the front boundary, in place of `rear-gap`.

```
front-gap <front>
```

- `front`: millimetres

### left-gap

Inside: [outbuilding](#outbuilding)

```
left-gap <gap>
```

- `gap`: millimetres
  - in `outbuilding`: *must*: "How far is the outbuilding from that side boundary?" Within 2 m of a boundary, outbuildings are held to 2.5 m high. Preview: `1000`.

### right-gap

Inside: [outbuilding](#outbuilding)

```
right-gap <gap>
```

- `gap`: millimetres
  - in `outbuilding`: *must*: "How far is the outbuilding from that side boundary?" Within 2 m of a boundary, outbuildings are held to 2.5 m high. Preview: `1000`.

### ob-roof

Inside: [outbuilding](#outbuilding)

```
roof [<form>]
```

- `form`: one of `flat`, `lean-to`, `gable`, `hip`

### ground-rise

Inside: [outbuilding](#outbuilding)

On sloping ground: how much higher the ground is on its highest side than at its lowest, where its heights are measured from.

```
ground-rise <rise>
```

- `rise`: millimetres

### hard-surface

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

Paving, a drive or a patio, in front of, beside or behind the house.

```
hard-surface <place>
```

- `place`: one of `front`, `side`, `rear`

### surface

Inside: [hard-surface](#hard-surface)

```
surface <surface>
```

- `surface`: one of `porous`, `drains-to-garden`, `impermeable`
  - in `hard-surface`: *must*: "What is the paving made of, and where does the rain go?" In front of the house, paving over 5 m² needs planning permission unless it is porous (gravel, permeable block paving) or the rain runs off into a lawn or border in your garden.

### rear-extension

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
rear-extension
```

Example: `rear-extension {`

### front-extension

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

Out from the front wall: `width full`, or a width and `from wall A N`.

```
front-extension
```

### ext-width

Inside: [rear-extension](#rear-extension), [front-extension](#front-extension)

```
width <width>
```

Example: `width full`

- `width`: see [extent](#extent-value)
  - in `rear-extension`: *default*: "Does the rear extension go across the whole back?" Drawn on the plans. Default `full`.
  - in `front-extension`: *default*: "Does the front extension go across the whole front?" Drawn on the plans and front elevation. Default `full`.

### porch

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

A porch is a small room with a door. Where the file places no room in it, the engine makes one that fills it, with a door in its front wall in line with the house's front door behind, opening inwards. To say otherwise, write the room: `porch { ...; walls { left P; front Q } }` and `room porch { on wall P; from wall Q 0; door on wall Q { width 900; from wall P 300; opens-into ground.porch; hinge left } }`.

```
porch
```

### hip-to-gable

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
hip-to-gable <side>
```

- `side`: one of `left`, `right`, `front`, `rear`

### dormer

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

Several on a slope: each after the first named (`dormer rear stair`); placed with `from wall A N` or `C` (one facing the left or right: `D` or `B`), the house's walls; `on rear-extension` for the leg of an L-shaped dormer.

```
dormer <face> [<dormer-on>] [<opening-name>]
```

- `face`: one of `rear`, `left`, `right`, `front`

### set-in-sides

Inside: [dormer](#dormer)

```
set-in-sides <set-in>
```

- `set-in`: millimetres
  - in `dormer`: *must*: "How far in from each side of the roof will the dormer sit?" Councils expect a dormer set in from the edges of the roof. Preview: `500`.

### set-up-eaves

Inside: [dormer](#dormer)

```
set-up-eaves <set-up>
```

- `set-up`: millimetres
  - in `dormer`: *must*: "How far up the roof from the eaves will the dormer start?" Councils expect a strip of roof below a dormer. Preview: `500`.

### set-down-ridge

Inside: [dormer](#dormer)

```
set-down-ridge <set-down>
```

- `set-down`: millimetres
  - in `dormer`: *must*: "How far below the ridge will the dormer's top be?" Councils expect a dormer to sit below the ridge. Preview: `200`.

### juliet-balcony

Inside: [dormer](#dormer)

```
juliet-balcony <juliet>
```

- `juliet`: one of `no`, `glass`, `railings`, `yes`
  - in `dormer`: *must*: "Will the dormer have a Juliet balcony, and is its balustrade glass or railings?" Drawn on the rear elevation; a Juliet balcony has no floor to step onto. Answer yes if the balustrade is not decided.

### dormer-roof

Inside: [dormer](#dormer)

```
roof
```

### rooflights

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
rooflights <roof> [<opening-name>]
```

Example: `rooflights rear-extension { count 2 }`

- `roof`: one of the [roof-slope](#choices) choices

### count

Inside: [rooflights](#rooflights)

```
count <count>
```

Example: `rooflights rear-extension { count 2 }`

- `count`: a count
  - in `rooflights`: *must*: "How many rooflights?" Drawn on the roof plan and elevations. Preview: `1`.

### length

Inside: [rooflights](#rooflights)

```
length <length>
```

- `length`: millimetres

### from-eaves

Inside: [rooflights](#rooflights)

```
from-eaves <from-eaves>
```

- `from-eaves`: millimetres

### gap

Inside: [rooflights](#rooflights)

`from wall A 2900` is where the first starts, along the house's own wall (A or C; on a slope facing sideways, D or B), and `gap` how far apart they stand. Without it they are spaced evenly. Rooflights of another size, or not evenly spaced, on the same slope: each after the first named (`rooflights main-front stair { count 1; ... }`).

```
gap <gap>
```

Example: `house { front 0; rear 0; gap 1000 }`

- `gap`: millimetres

### slope

Inside: [rooflights](#rooflights)

In a gabled or hipped roof of an outbuilding: which of its slopes, as seen from the street. Without it, the slope towards the house.

```
slope <slope>
```

- `slope`: one of `left`, `right`, `front`, `rear`

### remove

Inside: [scheme](#scheme), [revision](#revision)

A whole part, or a storey (`remove loft`). A room, window, door or fitting is taken out where it stands, in its storey or room.

```
remove <target>
```

Example: `remove garage`

- `target`: see [whole-removable](#whole-removable-value)

### remove-part

Inside: [scheme](#scheme), [revision](#revision)

A part of the house taken away: `remove garage left`, `remove chimney left`, `remove dormer rear`, `remove conservatory` (and, as above, `remove porch`, `remove rear-extension`).

```
remove <what>
```

- `what`: see [part-removable](#part-removable-value)

### material

Inside: [scheme](#scheme), [revision](#revision)

Materials, part by part, for the notes box: `match` the existing house or `new`.

```
material <element> [<opening-name>] <finish> [<text>]
```

Example: `material walls match "brick to match the existing house"`

- `element`: one of the [material-element](#choices) choices
- `finish`: one of `match`, `new`
- `text`: see [material-text](#material-text-value)

### look

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

How a room looks inside, for the 3D views and the pictures only. Nothing in it goes on a drawing, a form or to the council, and it changes no check; what the outside is made of is a `material`. Named by the room's storey and name, or `house` for every room: look ground.kitchen { floor "oak boards"; walls "sage green"; units "navy"; worktops "white marble"; lamps pendant } look house { walls "white"; light evening } Say colours and materials in plain words; `"plain"` puts one back as it was. A room's own goes before the house's, and a later version's before an earlier one's; what is left out stays as it was, so no `change` is needed. `lamps`: a `pendant` hangs, `downlights` are set in the ceiling, `flush` is flat on it. `light` is the light the whole house is seen in. Curtains and patterned wallpaper cannot be said yet. Furniture: each room has example pieces in 3D, and these lines change them. look ground.living { furniture sofa on wall D at window "grey"; furniture no television } look first.bedroom-2 { furniture none; furniture desk at window; furniture bed "oak" } `on wall` is the wall of that room it has its back to: its name, or its side of the room, `left`, `right`, `front` or `rear`; `at window` puts it at a window (of that wall, if both are given); without either the engine finds the best place. The words are its colour or material. The engine works out its size and exact place and keeps doors and the way through clear, so give no figures. The same piece twice is two of them. `none` empties the room but for what else is asked for, and `usual` puts the example back.

```
look <place>
```

- `place`: see [look-place](#look-place-value)

### look-floor

Inside: [look](#look)

```
floor <words>
```

- `words`: text in quotes

### look-walls

Inside: [look](#look)

```
walls <words>
```

- `words`: text in quotes

### look-ceiling

Inside: [look](#look)

```
ceiling <words>
```

- `words`: text in quotes

### look-units

Inside: [look](#look)

```
units <words>
```

- `words`: text in quotes

### look-worktops

Inside: [look](#look)

```
worktops <words>
```

- `words`: text in quotes

### look-lamps

Inside: [look](#look)

```
lamps <lamps>
```

- `lamps`: one of `pendant`, `downlights`, `flush`

### look-piece

Inside: [look](#look)

```
furniture <piece> [on wall <wall>] [at <spot>] [<words>]
```

- `piece`: one of the [furniture-kind](#choices) choices
- `wall`: see [look-wall](#look-wall-value)
- `spot`: see [look-spot](#look-spot-value)
- `words`: text in quotes

### look-no-piece

Inside: [look](#look)

```
furniture no <piece>
```

- `piece`: one of the [furniture-kind](#choices) choices

### look-furniture

Inside: [look](#look)

```
furniture <all>
```

- `all`: one of `none`, `usual`

### look-light

Inside: [look](#look)

```
light <light>
```

- `light`: one of `summer`, `winter`, `cloudy`, `evening`

### title

Inside: [scheme](#scheme), [revision](#revision)

A name for the scheme, printed after each drawing's title ("Proposed floor plans (Option A)"); a revision keeps its scheme's unless it gives its own. Without one, titles carry no name.

```
title <text>
```

- `text`: text in quotes

### accept

Inside: [scheme](#scheme), [revision](#revision)

A policy finding the user has decided to keep, with the reason (it goes in the covering letter). The check still reports it; it no longer holds up submission.

```
accept <rule> <reason>
```

- `rule`: a lower-case name
- `reason`: text in quotes

### retain

Inside: [scheme](#scheme), [revision](#revision)

Something kept as it is, labelled on the drawings ("chimney (retained)").

```
retain <target>
```

- `target`: see [retainable](#retainable-value)


## Value types

The pieces statements are built from.

### Choices

| Name | One of |
|---|---|
| `adjoining-side` | `left`, `right`, `rear`, `front` |
| `application-kind` | `householder`, `larger-home-extension`, `lawful-development-proposed`, `pre-app-advice` |
| `bay-shape` | `curved`, `angled`, `square` |
| `bng-exemption` | `householder`, `de-minimis`, `not-exempt` |
| `built-time` | `with-house`, `later` |
| `certificate` | `A`, `B`, `C`, `D` |
| `compass` | `north`, `north-north-east`, `north-east`, `east-north-east`, `east`, `east-south-east`, `south-east`, `south-south-east`, `south`, `south-south-west`, `south-west`, `west-south-west`, `west`, `west-north-west`, `north-west`, `north-north-west` |
| `document-kind` | `tree-survey`, `flood-risk-declaration`, `flood-risk-assessment`, `use-statement` |
| `door-kind` | `single`, `french`, `bifold`, `sliding`, `garage` |
| `dormer-face` | `rear`, `left`, `right`, `front` |
| `edge` | `left`, `right`, `front`, `rear` |
| `extension` | `side-extension`, `rear-extension`, `front-extension`, `porch`, `dormer`, `garage`, `outbuilding`, `conservatory` An outbuilding with a name is written with the name after it, not as one word. |
| `extension-roof` | `flat`, `lean-to`, `pitched`, `hip`, `gable`, `continue-main` |
| `finish` | `match`, `new` |
| `fire-rating` | `fd20`, `fd30`, `fd60` |
| `fixture-kind` | `bath`, `shower`, `wc`, `basin`, `partition`, `chimney-breast`, `worktop`, `sink`, `hob`, `oven`, `fridge`, `dishwasher`, `island` |
| `furniture-kind` | `bed`, `bedside-table`, `wardrobe`, `drawers`, `sofa`, `armchair`, `coffee-table`, `rug`, `television`, `bookcase`, `table`, `sideboard`, `desk`, `console` |
| `glazing` | `clear`, `obscure` |
| `ground-lie` | `flat`, `sloping`, `stepped` |
| `house-form` | `detached`, `semi-detached`, `end-terrace`, `mid-terrace` |
| `inner-build` | `stud`, `brick`, `block` |
| `juliet-balcony-kind` | `no`, `glass`, `railings`, `yes` "yes": a Juliet balcony whose balustrade is not decided, drawn as bars and not named. |
| `lamp-kind` | `pendant`, `downlights`, `flush` |
| `light-kind` | `summer`, `winter`, `cloudy`, `evening` |
| `look-furnished` | `none`, `usual` |
| `mansard-sides` | `two`, `all-round` |
| `map-mark` | `found`, `confirmed` |
| `material-element` | `walls`, `roof`, `low-pitch-roof`, `dormer-walls`, `dormer-roof`, `outbuilding-walls`, `outbuilding-roof`, `windows`, `doors`, `rainwater` `roof` is the house's own pitched roof and any new one like it; a dormer's faces and its flat top have their own words, `dormer-walls` and `dormer-roof`. With several outbuildings, `material outbuilding-roof shed new "..."` is the shed's own; a line without a name is for each that has none of its own. |
| `opening-kind` | `window`, `door`, `opening` |
| `other-land` | `none`, `owned` |
| `outbuilding-roof` | `flat`, `lean-to`, `gable`, `hip` |
| `outer-build` | `cavity`, `solid-brick`, `stone`, `timber-frame` |
| `part-by` | `beside`, `of` |
| `plot-edge` | `left`, `right`, `rear`, `front` |
| `protected-kind` | `no`, `national-landscape`, `national-park`, `broads`, `world-heritage-site`, `special-scientific-interest` |
| `ridge-direction` | `side-to-side`, `front-to-back` |
| `roof-form` | `hip`, `gable`, `half-hip`, `mansard`, `flat` |
| `roof-shape` | `flat`, `gable`, `hip`, `lean-to` |
| `roof-slope` | `main-front`, `main-rear`, `main-left`, `main-right`, `rear-extension`, `front-extension`, `side-extension`, `porch`, `outbuilding` `main-left` and `main-right` are the side slopes of a roof whose ridge runs front to back. |
| `run` | `front-to-rear`, `rear-to-front`, `left-to-right`, `right-to-left` |
| `side` | `left`, `right` |
| `stack-place` | `left`, `right`, `middle` On the left or right side of the house (on the party wall where there is one), or between them: then `across` is from the house's left or right wall to the nearer side of the stack. A house may have several: one on each side goes by its side (`chimney left`, `chimney right`); any other has a name after it (`chimney left kitchen`). |
| `storey` | `ground`, `first`, `second`, `loft` |
| `suggester` | `platform`, `professional`, `homeowner` |
| `surface-kind` | `porous`, `drains-to-garden`, `impermeable` |
| `surface-place` | `front`, `side`, `rear` |
| `survey-by` | `owner`, `surveyor`, `drawings`, `other` |
| `teller` | `council`, `pre-application`, `expert` |
| `tree-place` | `behind`, `in-front` |
| `trees-near` | `none`, `some` |
| `turn-hand` | `left`, `right` |
| `turning` | `clockwise`, `anticlockwise` |
| `wall-build` | `cavity`, `solid-brick`, `stone`, `timber-frame`, `stud`, `brick`, `block` |
| `yes-no` | `yes`, `no` |

### area-name value

```
[<name>]
```

- `name`: text in quotes

### beside value

```
[beside <host>]
```

- `host`: see [wall-host](#wall-host-value)

### door-into value

```
outside
<path>
```

### dormer-host value

```
rear-extension
```

### dormer-on value

```
[on <on>]
```

- `on`: see [dormer-host](#dormer-host-value)

### extent value

```
full
<width>
```

- `width`: millimetres

### fixture-name value

```
[<name>]
```

- `name`: a lower-case name

### issued-for value

`loft` is all the works in the main roof: dormers, gables, a new roof. Which of a design's applications the sheet was sent in, when there are several.

```
[for <stage> application <set>]
```

- `stage`: a lower-case name
- `set`: a lower-case name

### look-place value

```
house
<path>
```

### look-spot value

```
window
```

### look-wall value

```
<wall-id>
<edge>
```

### map-read value

```
[<mark> <source>]
```

- `mark`: one of `found`, `confirmed`
- `source`: text in quotes

### material-read value

```
[assumed]
```

### material-text value

```
[<text>]
```

- `text`: text in quotes

### opening value

```
openable
fixed-below <fixed>
fixed
```

- `fixed`: millimetres

### opening-name value

```
[<name>]
```

- `name`: a lower-case name

### part-removable value

```
garage <side>
chimney <side> <opening-name>
chimney <name>
chimney
conservatory
dormer <face> <dormer-on> <opening-name>
outbuilding <name>
```

- `side`: one of `left`, `right`
- `name`: a lower-case name
- `face`: one of `rear`, `left`, `right`, `front`

### ref value

```
<extension>
hip-to-gable
<path>
<storey>
```

### retainable value

```
chimney <side> <opening-name>
chimney <name>
chimney
chimney-breast
stair
main-roof
porch
```

- `side`: one of `left`, `right`, `middle`
- `name`: a lower-case name

### told-for value

```
[for <stage>]
```

- `stage`: a lower-case name

### told-note value

```
[reference <reference>]
```

- `reference`: text in quotes

### tree-stem value

```
[stem <stem>]
```

- `stem`: millimetres

### turn-kind value

```
landing
half-landing
winders <winders>
curve <curve> radius <radius>
```

- `winders`: a count
- `curve`: a count
- `radius`: millimetres

### turn-place value

```
after <after>
at <at>
```

- `after`: a count
- `at`: millimetres

### uprn-note value

```
[uprn <uprn>]
```

- `uprn`: text in quotes

### wall-host value

```
house
<extension>
<path>
```

### whole-removable value

```
<extension>
hip-to-gable
<storey>
```

### work-name value

```
side-extension
rear-extension
front-extension
porch
garage
conservatory
<outbuilding-part>
outbuilding
loft
rooflights
paving
chimney
```

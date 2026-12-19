# Planning DSL reference, nested syntax (version 0.2: the nested syntax (experimental))

The nested syntax (version 0.2), on trial side by side with 0.1 (`docs/reference.md`).
A file whose first line is `dsl 0.2` is read with `grammar/planning2.grammar` and
translated to 0.1 before it is checked and drawn, so both give the same drawings.

Written by `plandsl reference --v2`. Don't edit it by hand: change the grammar and run

```
cargo run -q -p plandsl -- reference --v2 > docs/reference-v2.md
```

## How to write it

```
Writing it
  A thing is a header line, then its properties in braces:
      room living {
        width 3860
        depth 3800 about
        at front-right
      }
  Properties end at a new line or `;`, so short things fit on one line:
      boundary { front 2600; rear 2400 }
  The header says what the thing is (its kind, its side, its name). Every
  measurement is its own named property. Properties come in any order; a missing
  one is the same as `?`, not known yet.
  Tags (`as R2`, `as W1`) are optional: leave them out. The engine numbers
  rooms, doors and windows on the drawings itself; add a tag only to keep a
  number someone has already used, e.g. on an earlier issue.

Schemes and revisions
  A scheme or revision says only what it adds, changes and removes on the
  block it is based on. A thing written plainly is new. `change` before a
  thing alters the one it is based on, found by what it is (a room by its
  name, a window by its wall and name); what it leaves out stays as it was:
      storey first {
        change room bedroom-4 { depth 3300 }
        room bathroom { change window rear { width 900 } }
      }
  A storey, or a room holding changes, is reached without `change`; what is
  written plainly inside a changed room is new, and a `part` in it replaces
  all the room's parts. `remove` takes a thing away where it is: in the
  scheme `remove garage`, `remove chimney left`, `remove dormer rear`,
  `remove rear-extension`; in a storey `remove room study`; in a room
  `remove window left`, `remove door rear garden`, `remove fixture basin-2`,
  `remove stair`, `remove opening rear`, `remove open-to ground.dining`.
  A design option is a scheme based on `existing` holding only its changes.

Names
  A wall may have one window, one door and one opening without a name; any
  further one takes a name after the wall (`window rear garden { ... }`), and
  `change` and `remove` find it by that name.

Directions
  left, right, front and rear always mean as seen from the street.
  `at x X y Y` places a room's front-left inside corner X to the right of and Y
  behind the front-left outside corner of the main house.
  `along N from END` places a window, door, fixture or porch N along its wall
  from the named end; without `from`, from the left (front and rear walls) or the
  front (side walls).
```

In a scheme or revision, `change` may come before: [room](#room), [window](#window), [door](#door), [opening](#wall-opening), [fixture](#fixture), [stair](#stair), [bay](#bay), [roof](#room-roof), [storey](#storey), [side-extension](#side-extension), [floor](#side-floor), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [dormer](#dormer), [garage](#garage), [chimney](#chimney), [conservatory](#conservatory), [outbuilding](#outbuilding), [main-roof](#main-roof), [footprint](#footprint), [walls](#walls), [rooflights](#rooflights).

## The example house

A made-up house, in full:

```
# A made-up 1930s semi-detached house, used as the public example.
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
listed-building no
article-4 no
ground-levels flat
trees none
other-land none
photos 8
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
      at front-left
      door front { width 900; along 450; swing in; hinge left }
      stair { width 900; rises front-to-rear; start 950; bulkhead first.bedroom-3 }
    }
    room living {
      width 3860
      depth 3800
      at front-right
      bay curved { width 2400; projection 600 }
      window front {
        width 2400
        height 1500
        sill 800
        along 750
        glazing clear
        opening openable
      }
      door left { width 800; along 300; swing in; hinge front }
    }
    room kitchen {
      width 5760
      depth 3760
      behind ground.living align right
      door front { width 800; along 1000; swing in; hinge right }
    }
  }
  storey first {
    floor 2750
    ceiling 2400
    room bedroom-1 {
      width 3600
      depth 3900
      at rear-right
      door left { width 760; along 100; swing in; hinge front }
    }
    room bedroom-2 {
      width 3600
      depth 3660
      at front-right
      door left { width 760; along 2600; swing in; hinge rear }
    }
    room bedroom-3 {
      width 1900
      depth 2400
      at front-left
      door rear { width 760; along 1000; swing in; hinge right }
    }
    room bathroom {
      width 2000
      depth 2900
      at rear-left
      window left {
        width 600
        height 900
        sill 1500
        along 1200
        glazing obscure
        opening fixed-below 1700
      }
      fixture bath { width 1700; depth 700; against rear; along 0 }
      door front { width 700; along 1200; swing in; hinge right }
    }
    room landing { width 2060; depth 2160; behind first.bedroom-3 align left }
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
  }
  rear-extension {
    width full
    depth 3500
    storeys 1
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
      at front-left in side-extension
      door right { width 800; along 2800; swing in; hinge rear }
    }
    room family {
      width 7025
      depth 3230
      at rear-left in rear-extension
      door front { width 1600; along 3000; swing in; hinge left }
    }
    # Behind the study, the rest of the side extension downstairs.
    room utility {
      width 1130
      depth 3560
      behind ground.study align left
      door right { width 800; along 1500; swing in; hinge front }
    }
  }
  storey first {
    room bedroom-4 {
      width 1130
      depth 3600
      at front-left in side-extension
      window left {
        width 600
        height 1000
        sill 1100
        along 1500
        glazing obscure
        opening fixed-below 1700
      }
      door right { width 700; along 2550; swing in; hinge front }
    }
    room dressing {
      width 1130
      depth 3960
      behind first.bedroom-4 align left
      door front { width 700; along 200; swing in; hinge left }
    }
    # The bathroom's flank window now faces the extension, so it goes (an extract fan replaces it).
    room bathroom { remove window left }
  }
}

revision after-pre-app based-on proposal {
  side-extension {
    change floor first { setback 300 }
  }
  storey first {
    change room bedroom-4 { depth 3300; at front-left in side-extension }
  }
}

alias first.bedroom-4 "Mia's room"
```

## What goes inside what

| Thing | Holds |
|---|---|
| top level | [dsl](#dsl), [project](#project), [address](#address), [council](#council), [front-faces](#front-faces), [tag-counters](#tag-counters), [numbers](#numbers), [alias](#alias), [application](#application), [applicant](#applicant), [issue](#issue), [submit](#submit), [versions-issued](#versions-issued), [survey-source](#survey-source), [pre-app](#pre-app), [precedent](#precedent), [ownership](#ownership), [biodiversity-gain](#biodiversity), [agricultural-holding](#agricultural-holding), [flood-zone](#flood-zone), [conservation-area](#conservation-area), [listed-building](#listed-building), [article-4](#article-4), [ground-levels](#ground-levels), [trees](#trees), [other-land](#other-land), [photos](#photos), [location-roads](#location-roads), [document](#document), [site](#site), [existing](#existing), [scheme](#scheme), [revision](#revision) |
| [numbers](#numbers) | [issued](#issued), [number](#number) |
| [site](#site) | [house](#house), [side](#side), [plot](#plot), [road](#road), [tree](#tree), [blue-land](#blue-land), [levels](#levels), [location-map](#location-map), [location-site](#location-site) |
| [existing](#existing) | [ground-level](#ground-level), [section](#section), [footprint](#footprint), [walls](#walls), [main-roof](#main-roof), [garage](#garage), [conservatory](#conservatory), [chimney](#chimney), [levels-note](#levels-note), [material](#existing-material), [storey](#storey), [side-extension](#side-extension), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [hip-to-gable](#hip-to-gable), [dormer](#dormer), [rooflights](#rooflights) |
| [scheme](#scheme) | [ground-level](#ground-level), [section](#section), [footprint](#footprint), [walls](#walls), [main-roof](#main-roof), [garage](#garage), [conservatory](#conservatory), [chimney](#chimney), [storey](#storey), [for](#for-application), [demolish](#demolish), [side-extension](#side-extension), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [hip-to-gable](#hip-to-gable), [dormer](#dormer), [rooflights](#rooflights), [remove](#remove), [remove](#remove-part), [material](#material), [title](#title), [accept](#accept), [retain](#retain) |
| [revision](#revision) | [ground-level](#ground-level), [section](#section), [footprint](#footprint), [walls](#walls), [main-roof](#main-roof), [garage](#garage), [conservatory](#conservatory), [chimney](#chimney), [storey](#storey), [for](#for-application), [demolish](#demolish), [side-extension](#side-extension), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [rear-extension](#rear-extension), [front-extension](#front-extension), [porch](#porch), [hip-to-gable](#hip-to-gable), [dormer](#dormer), [rooflights](#rooflights), [remove](#remove), [remove](#remove-part), [material](#material), [title](#title), [accept](#accept), [retain](#retain) |
| [side](#side) | [party-wall](#party-wall), [boundary](#boundary), [neighbour](#neighbour) |
| [boundary](#boundary) | [front](#front), [rear](#rear), [gap](#gap) |
| [neighbour](#neighbour) | [roof](#neighbour-roof), [type](#neighbour-type), [dormer](#neighbour-dormer), [rear-extension](#neighbour-extension), [house](#neighbour-house), [size](#neighbour-size) |
| [neighbour-extension](#neighbour-extension) | [depth](#depth) |
| [neighbour-house](#neighbour-house) | [front](#front), [rear](#rear), [gap](#gap) |
| [neighbour-size](#neighbour-size) | [ridge](#ridge), [width](#width), [eaves](#eaves) |
| [plot](#plot) | [front](#front), [rear](#rear) |
| [footprint](#footprint) | [width](#width), [depth](#depth) |
| [walls](#walls) | [external](#external), [internal](#internal) |
| [main-roof](#main-roof) | [ridge](#ridge), [hip-run](#hip-run), [ridge-runs](#ridge-runs), [overhang](#overhang), [eaves](#eaves) |
| [garage](#garage) | [detached](#detached), [walls](#garage-walls), [width](#width), [depth](#depth), [roof](#ext-roof) |
| [detached](#detached) | [behind](#behind), [out](#out) |
| [conservatory](#conservatory) | [along](#along), [width](#width), [depth](#depth), [roof](#ext-roof) |
| [chimney](#chimney) | [top](#chimney-top), [width](#width), [depth](#depth) |
| [storey](#storey) | [floor](#floor), [ceiling](#ceiling), [room](#room), [remove](#remove-room) |
| [room](#room) | [at](#at), [relative](#relative), [shift](#shift), [part](#part), [bay](#bay), [roof](#room-roof), [window](#window), [door](#door), [opening](#wall-opening), [remove](#remove-opening), [remove](#remove-fixture), [remove](#remove-stair), [remove](#remove-open-to), [stair](#stair), [open-to](#open-to), [fixture](#fixture), [width](#width), [depth](#depth) |
| [part](#part) | [relative](#relative), [shift](#shift), [width](#width), [depth](#depth) |
| [bay](#bay) | [projection](#projection), [roof](#bay-roof), [sill](#sill), [width](#width), [height](#height) |
| [bay-roof](#bay-roof) | [overhang](#overhang), [eaves](#eaves), [top](#roof-top) |
| [room-roof](#room-roof) | [overhang](#overhang), [eaves](#eaves), [top](#roof-top) |
| [window](#window) | [along](#along), [sill](#sill), [glazing](#glazing), [opening](#opening), [width](#width), [height](#height) |
| [door](#door) | [along](#along), [swing](#swing), [hinge](#hinge), [type](#door-type), [width](#width) |
| [wall-opening](#wall-opening) | [along](#along), [width](#width) |
| [stair](#stair) | [rises](#rises), [against](#against), [start](#start), [spiral](#spiral), [bulkhead](#bulkhead), [turn](#stair-turn), [width](#width) |
| [fixture](#fixture) | [out](#out), [along](#along), [against](#against), [width](#width), [depth](#depth) |
| [side-extension](#side-extension) | [storeys](#storeys), [roof](#ext-roof), [floor](#side-floor) |
| [ext-roof](#ext-roof) | [overhang](#overhang), [eaves](#eaves), [top](#roof-top) |
| [side-floor](#side-floor) | [setback](#setback), [side-space](#side-space) |
| [side-space](#side-space) | [front](#front), [rear](#rear), [gap](#gap) |
| [outbuilding](#outbuilding) | [walls](#garage-walls), [width](#width), [depth](#depth), [rear-gap](#rear-gap), [front-gap](#front-gap), [left-gap](#left-gap), [right-gap](#right-gap), [roof](#ob-roof), [ground-rise](#ground-rise) |
| [ob-roof](#ob-roof) | [eaves](#eaves), [top](#roof-top) |
| [hard-surface](#hard-surface) | [width](#width), [depth](#depth), [surface](#surface) |
| [rear-extension](#rear-extension) | [along](#along), [depth](#depth), [storeys](#storeys), [built](#built), [roof](#ext-roof), [width](#ext-width) |
| [front-extension](#front-extension) | [along](#along), [depth](#depth), [storeys](#storeys), [roof](#ext-roof), [width](#ext-width) |
| [porch](#porch) | [along](#along), [width](#width), [depth](#depth), [roof](#ext-roof) |
| [dormer](#dormer) | [along](#along), [width](#width), [height](#height), [set-in-sides](#set-in-sides), [set-up-eaves](#set-up-eaves), [set-down-ridge](#set-down-ridge), [juliet-balcony](#juliet-balcony), [roof](#dormer-roof) |
| [dormer-roof](#dormer-roof) | [eaves](#eaves), [top](#roof-top) |
| [rooflights](#rooflights) | [width](#width), [count](#count), [length](#length) |

## Top level

### dsl

Inside: the top level

```
dsl <version>
```

Example: `dsl 0.2`

- `version`: a version such as `0.1`

### project

Inside: the top level

```
project <name>
```

Example: `project "12 Example Close"`

- `name`: text in quotes

### address

Inside: the top level

```
address <text>
```

Example: `address "Exampleton EX1 2AB"`

- `text`: text in quotes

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

- `kind`: one of `householder`, `lawful-development-proposed`, `pre-app-advice`

### applicant

Inside: the top level

```
applicant <name>
```

Example: `applicant "A. Example"`

- `name`: text in quotes

### issue

Inside: the top level

```
issue <revision> date <date>
```

Example: `issue "P1" date 2026-12-15`

- `revision`: text in quotes
- `date`: a date (YYYY-MM-DD)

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

Who measured the existing house; the engine words the line on every sheet: owner "" / surveyor "<firm>" / drawings "<which drawings>" / other "<the whole line>"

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
flood-zone <zone>
```

Example: `flood-zone 1`

- `zone`: a count

### conservation-area

Inside: the top level

Designations the route rests on (see planning.grammar).

```
conservation-area <in> [<area>]
```

Example: `conservation-area no`

- `in`: one of `yes`, `no`
- `area`: see [area-name](#area-name-value)

### listed-building

Inside: the top level

```
listed-building <listed>
```

Example: `listed-building no`

- `listed`: one of `yes`, `no`

### article-4

Inside: the top level

```
article-4 <covered> [<area>]
```

Example: `article-4 no`

- `covered`: one of `yes`, `no`
- `area`: see [area-name](#area-name-value)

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

### photos

Inside: the top level

Photographs of the site taken, against the shot list written for you.

```
photos <count>
```

Example: `photos 8`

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

- `kind`: one of `tree-survey`, `flood-risk-declaration`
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

- `roof`: one of `hip`, `gable`, `half-hip`, `flat`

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

### main-roof

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
main-roof [<form>]
```

Example: `main-roof hip { eaves 5300; ridge 8100 }`

- `form`: one of `hip`, `gable`, `half-hip`, `flat`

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

### overhang

Inside: [main-roof](#main-roof), [bay-roof](#bay-roof), [room-roof](#room-roof), [ext-roof](#ext-roof)

```
overhang <overhang>
```

- `overhang`: millimetres

### garage

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

A garage against the house's side wall from the front back, unless `detached`.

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

Inside: [detached](#detached), [fixture](#fixture)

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
chimney [<side>]
```

Example: `chimney right`

- `side`: one of `left`, `right`

### chimney-top

Inside: [chimney](#chimney)

```
top <top>
```

- `top`: millimetres

### levels-note

Inside: [existing](#existing)

```
levels-note <text>
```

- `text`: text in quotes

### existing-material

Inside: [existing](#existing)

What the house is built of now, part by part (`material walls "red brick"`).

```
material <element> <text>
```

- `element`: one of `walls`, `roof`, `low-pitch-roof`, `windows`, `doors`, `rainwater`
- `text`: text in quotes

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

### room

Inside: [storey](#storey)

```
room <name> [as <tag>]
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

### at

Inside: [room](#room)

```
at <place>
```

Example: `at front-left`

- `place`: see [at-place](#at-place-value)
  - in `room`: *must*: "Where is the {room}?" Rooms are placed against each other to build the plan. Preview: `at front-left`.

### relative

Inside: [room](#room), [part](#part)

Placed against another room: `behind ground.hall align left`. In a `part`, leave out the room: `left-of align rear` is beside its own room.

No keyword: do not write `relative`; the line starts with the value itself.

```
<relation> [<other>] align <edge>
```

Example: `behind ground.living align right`

- `relation`: one of `behind`, `in-front-of`, `left-of`, `right-of`
- `other`: see [own-or-path](#own-or-path-value)
- `edge`: one of `left`, `right`, `front`, `rear`

### shift

Inside: [room](#room), [part](#part)

Moves the room from where its placement puts it: `shift rear 420`.

```
shift <dir> <by>
```

- `dir`: one of `left`, `right`, `front`, `rear`
- `by`: millimetres

### part

Inside: [room](#room)

Another rectangle of the same room, e.g. the short leg of an L.

```
part
```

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

A window in this room's wall; a second one on the same wall takes a name after the wall: `window rear garden { ... }`.

```
window <wall> [<opening-name>] [as <tag>]
```

Example: `window front {`

- `wall`: one of `front`, `rear`, `left`, `right`

### door

Inside: [room](#room)

```
door <wall> [<opening-name>] [as <tag>]
```

Example: `door front { width 900; along 450; swing in; hinge left }`

- `wall`: one of `front`, `rear`, `left`, `right`

### wall-opening

Inside: [room](#room)

A doorless opening in this room's wall: a gap with no leaf, joining the rooms on either side (`width` and `along` inside).

```
opening <wall> [<opening-name>]
```

- `wall`: one of `front`, `rear`, `left`, `right`

### remove-opening

Inside: [room](#room)

In a scheme: this room's window, door or opening on that wall comes out, found by its name (none for the wall's unnamed one): `remove window rear garden`.

```
remove <kind> <wall> [<opening-name>] [<near>]
```

Example: `room bathroom { remove window left }`

- `kind`: one of `window`, `door`, `opening`
- `wall`: one of `front`, `rear`, `left`, `right`
- `near`: see [near-along](#near-along-value)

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

### along

Inside: [window](#window), [door](#door), [wall-opening](#wall-opening), [fixture](#fixture), [porch](#porch), [front-extension](#front-extension), [rear-extension](#rear-extension), [conservatory](#conservatory), [dormer](#dormer)

```
along <offset> [<from>]
```

Example: `door front { width 900; along 450; swing in; hinge left }`

- `offset`: millimetres
  - in `window`: *must*: "Where along the wall is this window?" Drawn on the plans and elevations. Preview: `500`.
  - in `door`: *must*: "Where along the wall is this door?" Drawn on the plans. Preview: `200`.
  - in `fixture`: *default*: "Where along the wall is the {fixture}?" Drawn on the plans. Preview: `100`.
  - in `porch`: *must*: "Where along the front is the porch?" Drawn on the plans and front elevation. Preview: `1000`.
- `from`: see [from-end](#from-end-value)
  - in `window`: *must*: "Where along the wall is this window?" Drawn on the plans and elevations. Preview: `500`.
  - in `door`: *must*: "Where along the wall is this door?" Drawn on the plans. Preview: `200`.
  - in `fixture`: *default*: "Where along the wall is the {fixture}?" Drawn on the plans. Preview: `100`.
  - in `porch`: *must*: "Where along the front is the porch?" Drawn on the plans and front elevation. Preview: `1000`.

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

### swing

Inside: [door](#door)

```
swing <swing>
```

Example: `door front { width 900; along 450; swing in; hinge left }`

- `swing`: one of `in`, `out`, `sliding`
  - in `door`: *default*: "Which way does the door open?" Drawn on the plans. Default `in`.

### hinge

Inside: [door](#door)

```
hinge <hinge>
```

Example: `door front { width 900; along 450; swing in; hinge left }`

- `hinge`: one of `left`, `right`, `front`, `rear`
  - in `door`: *default*: "Which side is it hinged?" Drawn on the plans. Default `left`.

### door-type

Inside: [door](#door)

```
type <style>
```

- `style`: one of `single`, `french`, `bifold`, `garage`

### stair

Inside: [room](#room)

```
stair
```

Example: `stair { width 900; rises front-to-rear; start 950; bulkhead first.bedroom-3 }`

### rises

Inside: [stair](#stair)

```
rises <direction>
```

Example: `stair { width 900; rises front-to-rear; start 950; bulkhead first.bedroom-3 }`

- `direction`: one of `front-to-rear`, `rear-to-front`, `left-to-right`, `right-to-left`
  - in `stair`: *must*: "Which way does the stair go up?" Drawn on the plans.

### against

Inside: [stair](#stair)

The wall the flight runs along (left, or front for a flight rising across the room, unless said) and the gap before its first step.

```
against <side>
```

Example: `fixture bath { width 1700; depth 700; against rear; along 0 }`

- `side`: one of `front`, `rear`, `left`, `right`

### start

Inside: [stair](#stair)

```
start <start>
```

Example: `stair { width 900; rises front-to-rear; start 950; bulkhead first.bedroom-3 }`

- `start`: millimetres

### spiral

Inside: [stair](#stair)

A spiral stair, `width` across.

```
spiral <turning>
```

- `turning`: one of `clockwise`, `anticlockwise`

### bulkhead

Inside: [stair](#stair)

The room upstairs whose floor is boxed up over the stairs, giving them their headroom.

```
bulkhead <over>
```

Example: `stair { width 900; rises front-to-rear; start 950; bulkhead first.bedroom-3 }`

- `over`: a path such as `ground.living`

### stair-turn

Inside: [stair](#stair)

Where it turns, in treads from the bottom or in mm along the flight from the first step (rounded down to whole treads), and which way going up: `turn left landing after 4`, `turn right winders 3 after 10`, `turn left half-landing after 7` (a dog-leg), `turn left landing at 900`.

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

A bath, shower and so on; a second of a kind takes a name: `fixture basin basin-2`. Kitchen: `fixture worktop` (a run of base units), `sink`, `hob` and `dishwasher` in a run, `oven` and `fridge` (tall units), `island`. `out 1100` stands a fitting that far clear of its wall; an island stands 1000 out unless it says.

```
fixture <kind> [<name>]
```

Example: `fixture bath { width 1700; depth 700; against rear; along 0 }`

- `kind`: one of the [fixture-kind](#choices) choices
- `name`: see [fixture-name](#fixture-name-value)

### against

Inside: [fixture](#fixture)

```
against <wall>
```

Example: `fixture bath { width 1700; depth 700; against rear; along 0 }`

- `wall`: one of `front`, `rear`, `left`, `right`

### width

Inside: [footprint](#footprint), [garage](#garage), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [conservatory](#conservatory), [chimney](#chimney), [room](#room), [part](#part), [bay](#bay), [window](#window), [door](#door), [wall-opening](#wall-opening), [stair](#stair), [fixture](#fixture), [porch](#porch), [dormer](#dormer), [rooflights](#rooflights), [neighbour-size](#neighbour-size)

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
  - in `stair`: *must*: "How wide is the stair?" Drawn on the plans. Preview: `850`.
  - in `fixture`: *default*: "How wide is the {fixture}?" Standard sizes are used unless you say otherwise. Preview: `700`.
  - in `porch`: *must*: "How wide is the porch?" Drawn on the plans and front elevation. Preview: `2000`.
  - in `dormer`: *must*: "How wide will the dormer be?" Officers judge a dormer by how much of the roof it fills. Preview: `4000`.
  - in `neighbour-size`: *must*: "How wide is next door's house, from the street?" Next door is drawn in outline on the street scene, beside your house. Preview: `6000`.

### depth

Inside: [footprint](#footprint), [garage](#garage), [outbuilding](#outbuilding), [hard-surface](#hard-surface), [conservatory](#conservatory), [chimney](#chimney), [room](#room), [part](#part), [fixture](#fixture), [porch](#porch), [rear-extension](#rear-extension), [front-extension](#front-extension), [neighbour-extension](#neighbour-extension)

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
  - in `fixture`: *default*: "How deep is the {fixture}?" Standard sizes are used unless you say otherwise. Preview: `700`.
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

Which application this scheme is drawn for, when one house has two.

```
for <kind>
```

- `kind`: one of `householder`, `lawful-development-proposed`, `pre-app-advice`

### demolish

Inside: [scheme](#scheme), [revision](#revision)

```
demolish <thing>
```

- `thing`: see [demolishable](#demolishable-value)

### side-extension

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

In a revision, a side extension, rear extension or porch with only some of its properties changes the one it inherits: `side-extension { floor first { … } }`.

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

One floor of a side extension: how far back from the front wall it starts, and the gap from its side wall to the boundary.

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

Inside: [side-floor](#side-floor)

```
side-space
```

Example: `side-space { gap 1000 }`

### outbuilding

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

A building in the garden standing apart from the house: a shed, garden room or home office, placed by its gaps to the rear boundary and one side boundary. Its roof heights are above the ground it stands on.

```
outbuilding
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

Out from the front wall: `width full`, or a width and `along N` from the left end.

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

```
porch
```

### hip-to-gable

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
hip-to-gable <side>
```

- `side`: one of `left`, `right`

### dormer

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

Several on a slope: each after the first named (`dormer rear stair`); placed with `along N from left|right` (a side dormer: `from front|rear`); `on rear-extension` for the leg of an L-shaped dormer (see planning.grammar).

```
dormer <face> [<dormer-on>] [<opening-name>]
```

- `face`: one of `rear`, `left`, `right`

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

- `juliet`: one of `yes`, `no`
  - in `dormer`: *must*: "Will the dormer have a Juliet balcony?" Drawn on the rear elevation; a Juliet balcony has no floor to step onto.

### dormer-roof

Inside: [dormer](#dormer)

```
roof
```

### rooflights

Inside: [existing](#existing), [scheme](#scheme), [revision](#revision)

```
rooflights <roof>
```

Example: `rooflights rear-extension { count 2 }`

- `roof`: one of `main-front`, `main-rear`, `main-left`, `main-right`, `rear-extension`, `front-extension`, `side-extension`, `porch`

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

### remove

Inside: [scheme](#scheme), [revision](#revision)

```
remove <target>
```

Example: `remove garage`

- `target`: see [ref](#ref-value)

### remove-part

Inside: [scheme](#scheme), [revision](#revision)

A part of the house taken away: `remove garage left`, `remove chimney left`, `remove dormer rear`, `remove conservatory` (and, as above, `remove porch`, `remove rear-extension`).

```
remove <what>
```

- `what`: see [part-removable](#part-removable-value)

### material

Inside: [scheme](#scheme), [revision](#revision)

```
material <element> <finish> [<text>]
```

Example: `material walls match "brick to match the existing house"`

- `element`: one of `walls`, `roof`, `low-pitch-roof`, `windows`, `doors`, `rainwater`
- `finish`: one of `match`, `new`
- `text`: see [material-text](#material-text-value)

### title

Inside: [scheme](#scheme), [revision](#revision)

A name for the scheme, printed after each drawing's title ("Proposed floor plans (Option A)"); a revision keeps its scheme's unless it gives its own. Without one, titles carry no name.

```
title <text>
```

- `text`: text in quotes

### accept

Inside: [scheme](#scheme), [revision](#revision)

```
accept <rule> <reason>
```

- `rule`: a lower-case name
- `reason`: text in quotes

### retain

Inside: [scheme](#scheme), [revision](#revision)

```
retain <target>
```

- `target`: one of `chimney`, `stair`, `main-roof`, `porch`


## Value types

The pieces statements are built from.

### Choices

| Name | One of |
|---|---|
| `application-kind` | `householder`, `lawful-development-proposed`, `pre-app-advice` |
| `bay-shape` | `curved`, `angled`, `square` |
| `bng-exemption` | `householder`, `de-minimis`, `not-exempt` |
| `built-time` | `with-house`, `later` |
| `certificate` | `A`, `B`, `C`, `D` |
| `compass` | `north`, `north-north-east`, `north-east`, `east-north-east`, `east`, `east-south-east`, `south-east`, `south-south-east`, `south`, `south-south-west`, `south-west`, `west-south-west`, `west`, `west-north-west`, `north-west`, `north-north-west` |
| `corner` | `front-left`, `front-right`, `rear-left`, `rear-right` |
| `document-kind` | `tree-survey`, `flood-risk-declaration` |
| `door-kind` | `single`, `french`, `bifold`, `garage` |
| `dormer-face` | `rear`, `left`, `right` |
| `edge` | `left`, `right`, `front`, `rear` |
| `extension` | `side-extension`, `rear-extension`, `front-extension`, `porch`, `dormer`, `garage`, `outbuilding`, `conservatory` |
| `extension-roof` | `flat`, `lean-to`, `pitched`, `hip`, `gable`, `continue-main` |
| `finish` | `match`, `new` |
| `fixture-kind` | `bath`, `shower`, `wc`, `basin`, `partition`, `chimney-breast`, `worktop`, `sink`, `hob`, `oven`, `fridge`, `dishwasher`, `island` |
| `glazing` | `clear`, `obscure` |
| `ground-lie` | `flat`, `sloping`, `stepped` |
| `house-form` | `detached`, `semi-detached`, `end-terrace`, `mid-terrace` |
| `material-element` | `walls`, `roof`, `low-pitch-roof`, `windows`, `doors`, `rainwater` |
| `opening-kind` | `window`, `door`, `opening` |
| `other-land` | `none`, `owned` |
| `outbuilding-roof` | `flat`, `lean-to`, `gable`, `hip` |
| `plot-edge` | `left`, `right`, `rear`, `front` |
| `relation` | `behind`, `in-front-of`, `left-of`, `right-of` |
| `retainable` | `chimney`, `stair`, `main-roof`, `porch` |
| `ridge-direction` | `side-to-side`, `front-to-back` |
| `roof-form` | `hip`, `gable`, `half-hip`, `flat` |
| `roof-shape` | `flat`, `gable`, `hip`, `lean-to` |
| `roof-slope` | `main-front`, `main-rear`, `main-left`, `main-right`, `rear-extension`, `front-extension`, `side-extension`, `porch` `main-left` and `main-right` are the side slopes of a roof whose ridge runs front to back. |
| `run` | `front-to-rear`, `rear-to-front`, `left-to-right`, `right-to-left` |
| `side` | `left`, `right` |
| `storey` | `ground`, `first`, `second`, `loft` |
| `surface-kind` | `porous`, `drains-to-garden`, `impermeable` |
| `surface-place` | `front`, `side`, `rear` |
| `survey-by` | `owner`, `surveyor`, `drawings`, `other` |
| `swing` | `in`, `out`, `sliding` |
| `tree-place` | `behind`, `in-front` |
| `trees-near` | `none`, `some` |
| `turn-hand` | `left`, `right` |
| `turning` | `clockwise`, `anticlockwise` |
| `wall` | `front`, `rear`, `left`, `right` |
| `yes-no` | `yes`, `no` |

### area-name value

```
[<name>]
```

- `name`: text in quotes

### at-place value

```
<corner> in <part>
x <x> y <y>
<corner>
```

- `corner`: one of `front-left`, `front-right`, `rear-left`, `rear-right`
- `part`: one of `side-extension`, `rear-extension`, `front-extension`, `porch`, `dormer`, `garage`, `outbuilding`, `conservatory`
- `x`: millimetres
- `y`: millimetres

### demolishable value

```
garage
conservatory
chimney
porch
outbuilding
room <room>
```

- `room`: a path such as `ground.living`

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

### from-end value

`offset 600 from right` measures from the other end of the wall.

```
[from <end>]
```

- `end`: one of `left`, `right`, `front`, `rear`

### material-text value

```
[<text>]
```

- `text`: text in quotes

### near-along value

The old way to pick one of several on a wall; a name is better.

```
[along <along>]
```

- `along`: millimetres

### opening value

```
openable
fixed-below <fixed>
fixed
```

- `fixed`: millimetres

### opening-name value

The name of a window, door or opening, to tell it from others on the same wall.

```
[<name>]
```

- `name`: a lower-case name

### own-or-path value

A room, or nothing for a part's own room.

```
[<path>]
```

### part-removable value

```
garage <side>
chimney <side>
chimney
conservatory
dormer <face> <dormer-on> <opening-name>
```

- `side`: one of `left`, `right`
- `face`: one of `rear`, `left`, `right`

### ref value

```
<tag>
<extension>
<path>
```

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
```

- `winders`: a count

### turn-place value

```
after <after>
at <at>
```

- `after`: a count
- `at`: millimetres

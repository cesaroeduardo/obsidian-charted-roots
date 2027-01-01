# Charted Roots: enhanced fork for Obsidian

> This is an unofficial, modified fork of [Charted Roots](https://github.com/banisterious/obsidian-charted-roots), originally created by **banisterious** and its contributors. The new tree, profile and calendar interface in this fork is primarily in Brazilian Portuguese. This fork is not endorsed by the original project.

The fork adds a family tree inspired by MyHeritage, a sidebar profile for each person, and a dedicated birthday calendar. It keeps the original plugin's GEDCOM and Gramps import and export, maps, reports, evidence tracking and worldbuilding tools.

![Linhagem pedigree view](docs/images/fork-pedigree.png)

*All screenshots in the sections about this fork use a fictional demo family.*

## Credits and license

Charted Roots is distributed under the MIT License. See [LICENSE.md](LICENSE.md) for the full license text.

```text
MIT License

Copyright (c) 2025 banisterious

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Installation

### BRAT

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from Obsidian's Community plugins.
2. Open the command palette and run **BRAT: Add a beta plugin for testing**.
3. Enter `cesaroeduardo/obsidian-charted-roots`.
4. Enable **Charted Roots** in Settings → Community plugins.

This fork uses the same plugin ID, `charted-roots`, as the original plugin. Installing it into the same vault replaces the original plugin's files. Back up your vault and plugin settings first if you are switching. The Obsidian Community plugins directory provides the original plugin.

### Manual installation

1. Download `main.js`, `styles.css` and `manifest.json` from the [fork's releases](https://github.com/cesaroeduardo/obsidian-charted-roots/releases).
2. Copy them to `<vault>/.obsidian/plugins/charted-roots/`.
3. Reload Obsidian and enable the plugin.

### From source

```bash
git clone https://github.com/cesaroeduardo/obsidian-charted-roots
cd obsidian-charted-roots
npm install
npm run build
```

Copy the same three files into your vault's plugin folder.

## Getting started

Create a Markdown note for each person and link relatives with wikilinks. Set the default starting person's `cr_id` in the plugin settings under **Árvore genealógica → Pessoa raiz padrão (cr_id)**. There you can also choose the initial view and the number of generations.

Run **Open heritage tree** from the command palette, or embed a tree in a note:

````markdown
```charted-roots-tree
root: lucas
view: pedigree
generations: 3
```
````

## What this fork adds

### Family trees

- **Árvore**: a top-down tree showing partners, children and surrounding generations. Multiple unions are drawn separately. Connections to former partners (divorced, separated or annulled) are dashed.
- **Linhagem**: a horizontal, MyHeritage-style pedigree. Neutral cards show each ancestor's relationship to the starting person, such as Pai, Mãe or Avó paterna. Cards in the same generation have the same height. Use the arrow beside a card to make that person the new root.
- **Descendentes**: the starting person, their partners and descendants. Each card also has an arrow for changing the root.
- **Leque**: a fan chart of ancestors.
- People without a photo, or whose photo cannot be loaded, are shown with a silhouette chosen from the `sex` field.

![Family tree with multiple unions](docs/images/fork-family.png)

| Descendentes | Leque |
|---|---|
| ![Descendants view](docs/images/fork-descendants.png) | ![Fan chart](docs/images/fork-fan.png) |

### Navigation and search

- Scroll with two fingers on a trackpad, use the mouse wheel, or drag the canvas to pan.
- Pinch on a trackpad, or hold Ctrl or Cmd while scrolling, to zoom around the cursor.
- Search for a person by name. Selecting a search result focuses that person in the tree and updates the sidebar profile if one is already open.

![Tree search beside the sidebar profile](docs/images/fork-search.png)

### Sidebar profile

Click a person to open their profile in the right sidebar, or configure the plugin to open the note in a tab.

- Shows the person's relationship to the root, including relationships by marriage and other affinity relationships marked **afinidade**.
- Shows nicknames, birth and death details, locations, occupation and the paternal or maternal side of the family.
- Shows a countdown to the next birthday when a living person's birthday is less than 90 days away.
- **Redes sociais** displays links with the logo of each social network.
- Lists parents, partners, siblings and children as clickable avatars.
- **Uniões** lists each union with its partner and status. Child avatars under a union open that child's profile, and clicking the union opens the partner's profile.
- **Documentos** collects linked PDFs, images and document notes.
- **Pendências** is a to-do list. Checking or unchecking an item updates the corresponding Markdown task in the person's note.
- The profile also displays **Linha do tempo** and **Fontes** when those sections exist.

![Sidebar profile, unions, documents and tasks](docs/images/fork-profile.png)

### Birthday calendar

Run **Abrir calendário de aniversários** to open the monthly calendar. Use the **Nascimento** and **Falecimento** filters to choose which events appear. **Mostrar falecidos** controls whether deceased people's birthdays are shown. The calendar also lists upcoming birthdays.

![Birthday calendar](docs/images/fork-calendar.png)

### The 110-year rule

A person born 110 or more years ago, calculated from the difference between the current year and the birth year, is treated as deceased if no death date is recorded. The inference does not write a death date to the note.

### Mobile

The trees, search, sidebar profile and birthday calendar adapt to Obsidian mobile, with touch controls for moving and zooming the tree.

<img src="docs/images/fork-mobile.png" alt="Person profile on a 390 by 844 mobile screen" width="300">

## Frontmatter

```yaml
---
cr_type: person
cr_id: lucas
name: Lucas Valverde
apelido: [Lu]
sex: M
born: 1990-01-13
father: "[[Tomás Valverde]]"
mother: "[[Laura Monteiro]]"
children:
  - "[[Nora Valverde]]"
spouse1: "[[Sofia Lacerda]]"
spouse1_id: sofia
spouse1_marriage_status: current
spouse1_marriage_date: 2016
foto: "[[Fotos/Lucas Valverde.jpg]]"
local_nascimento: Vila Aurora
cidade: Porto Claro
profissao: Designer
instagram: lucas.demo
facebook: lucas.demo
documentos:
  - "[[Documentos/Registro familiar.pdf]]"
---
```

| Field | Description |
|---|---|
| `cr_type`, `cr_id`, `name` | Identify a person note (`person`), give it a unique ID and set the display name. |
| `father`, `mother`, `children` | Links to parents and children. |
| `born`, `died` | Birth and death dates. Use `YYYY-MM-DD`, or a year when only the year is known. |
| `sex` | `M` or `F` selects the corresponding silhouette; missing or other values use a neutral silhouette. |
| `status` | `falecido` or `falecida` marks the person as deceased in the sidebar profile. `cr_living` is also used by the tree. |
| `foto`, `media` | `foto` is the preferred portrait. The first resolvable image in `media` is the fallback. |
| `apelido` | One nickname or a list of nicknames. If absent, the profile uses the person's `nickname`. |
| `local_nascimento`, `local_falecimento`, `local_sepultamento`, `local_casamento`, `local_batismo`, `cidade` | Birth, death, burial, marriage and baptism locations, and city. |
| `profissao` | Occupation. |
| `lado` | Family side, for example `paterno` or `materno`. |

### Social networks

| Field | Network |
|---|---|
| `instagram` | Instagram |
| `facebook` | Facebook |
| `linkedin` | LinkedIn |
| `youtube` | YouTube |
| `x` | X (`twitter` is accepted as a fallback) |
| `threads` | Threads |
| `tiktok` | TikTok |
| `github` | GitHub |
| `site` | Personal website (`website` is accepted as a fallback) |

Each social field accepts a username, with or without `@`, or a URL. `site` requires a domain or URL. The profile can also read lines such as `Instagram: https://www.instagram.com/lucas.demo` from the note body.

### Multiple unions

Start with `spouse1` and continue with `spouse2`, `spouse3` and so on. Replace `N` below with the union number. A single partner can also be recorded with `spouse`.

| Field | Description |
|---|---|
| `spouseN` | Link to the partner, for example `"[[Sofia Lacerda]]"`. |
| `spouseN_id` | Partner's `cr_id`. |
| `spouseN_marriage_status` | `current`, `divorced`, `widowed`, `separated` or `annulled`. |
| `spouseN_marriage_date` | Marriage or union start date. |
| `spouseN_divorce_date` | Divorce date. |
| `spouseN_marriage_location`, `spouseN_marriage_location_id` | Marriage location and the location's `cr_id`. |
| `spouseN_marriage_type` | Type of union. |

### Portuguese property names

The tree reads the standard fields above directly. To use names such as `pai`, `mae`, `filhos`, `nascimento` and `falecimento`, map them with the plugin's [property aliases](https://github.com/banisterious/obsidian-charted-roots/wiki/Settings-And-Configuration#property-aliases). The sidebar-specific fields such as `apelido`, `local_nascimento` and `documentos` work without alias configuration.

### Note sections

```markdown
## Linha do tempo

### Mudança para Porto Claro
- **Data:** 2012-03-01
- **Local:** Porto Claro
- **Descrição:** Início de um novo trabalho.

## Documentos
- [[Documentos/Registro familiar.pdf]]

## Fontes
- Registro familiar fictício

## Pendências
- [ ] Digitalizar as fotos do álbum de família.
- [x] Registrar a data de nascimento.
```

Documents can be linked from the frontmatter (`documentos`, `documents`, `fontes`, `sources`, `media`, `anexos`, `attachments` and similar fields), from the note body, or from a document note that links back to the person. A document note can list its people in `pessoas`. Checking a task changes only its checkbox.

## Inherited features

- Interactive classic family chart, canvas trees and printable pedigree, descendant, hourglass and fan charts.
- Import and export: GEDCOM 5.5.1, GEDCOM X, Gramps XML, CSV and other formats.
- Maps, reports, book builder, statistics, evidence tracking and data quality tools.
- Dynamic content blocks embedded in notes, Obsidian Bases and property aliases.
- Fictional date systems and worldbuilding tools for universes, places and organizations.

See the [original project's wiki](https://github.com/banisterious/obsidian-charted-roots/wiki) for documentation of these features, and [CHANGELOG.md](CHANGELOG.md) for version history.

## Resumo em português

Este é um fork não oficial do [Charted Roots](https://github.com/banisterious/obsidian-charted-roots), criado originalmente por **banisterious** e distribuído sob a [licença MIT](LICENSE.md). O fork adiciona as visões Árvore, Linhagem, Leque e Descendentes, navegação por trackpad, um perfil lateral com redes sociais, uniões, documentos e pendências, e um calendário de aniversários, com suporte a celular.

Para instalar, use o **BRAT** com o repositório `cesaroeduardo/obsidian-charted-roots`. Defina a pessoa inicial em **Árvore genealógica → Pessoa raiz padrão (cr_id)** e execute o comando **Open heritage tree**. Os campos aceitos estão descritos na seção [Frontmatter](#frontmatter).

## Issues

Report problems specific to this fork in [this repository's issues](https://github.com/cesaroeduardo/obsidian-charted-roots/issues). For the original plugin, see the [upstream repository](https://github.com/banisterious/obsidian-charted-roots).

## Acknowledgments

- [Charted Roots](https://github.com/banisterious/obsidian-charted-roots), by banisterious and contributors
- [Obsidian Plugin API](https://docs.obsidian.md/Plugins)
- [family-chart](https://github.com/donatso/family-chart)

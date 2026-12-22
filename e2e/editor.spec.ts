import { expect, test } from './fixtures';
import {
  addNode,
  dragNode,
  dragWire,
  getGraph,
  handle,
  nodeEl,
  nodeId,
  nodeIds,
  nodePosition,
  openEditor,
} from './helpers/graph';
import { runCommand } from './helpers/shell';

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test.describe('adding nodes', () => {
  test('drags a node from the palette onto the canvas at the drop point', async ({ page }) => {
    const canvas = page.locator('.react-flow__pane');
    await page.getByTestId('palette-item-operator').dragTo(canvas, {
      targetPosition: { x: 200, y: 150 },
    });
    const [id] = await nodeIds(page, 'operator');
    expect(id).toBeDefined();
    await expect(nodeEl(page, id!)).toBeVisible();

    // Default viewport is identity, so flow coords ≈ pane coords minus the drop offset, snapped.
    const position = await nodePosition(page, id!);
    expect(position.x % 16).toBe(0);
    expect(position.y % 16).toBe(0);
    expect(Math.abs(position.x - (200 - 90))).toBeLessThanOrEqual(8);
    expect(Math.abs(position.y - (150 - 14))).toBeLessThanOrEqual(8);
  });

  test('adds a node by clicking the palette and disables singletons', async ({ page }) => {
    await expect(page.getByTestId('palette-item-output')).toBeDisabled();
    await addNode(page, 'keyboard');
    await expect(page.getByTestId('palette-item-keyboard')).toBeDisabled();
    await addNode(page, 'operator');
    await addNode(page, 'operator');
    expect(await nodeIds(page, 'operator')).toHaveLength(2);
  });

  test('places clicked nodes without overlapping existing ones', async ({ page }) => {
    const ids = [
      await addNode(page, 'operator'),
      await addNode(page, 'envelope'),
      await addNode(page, 'lfo'),
    ];
    const boxes = await Promise.all(ids.map((id) => nodeEl(page, id).boundingBox()));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap =
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height;
        expect(overlap, `nodes ${i} and ${j} overlap`).toBe(false);
      }
    }
  });

  test('adds a node from the command palette', async ({ page }) => {
    await runCommand(page, 'add node lfo');
    expect(await nodeIds(page, 'lfo')).toHaveLength(1);
  });

  test('filters the palette by name and keyword', async ({ page }) => {
    await page.getByTestId('palette-search').fill('echo');
    await expect(page.getByTestId('palette-item-delay')).toBeVisible();
    await expect(page.getByTestId('palette-item-operator')).toBeHidden();
  });
});

test.describe('connections', () => {
  test('connects an operator to the output with a typed edge', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const out = await nodeId(page, 'output');
    await dragWire(page, handle(page, op, 'out', 'source'), handle(page, out, 'in', 'target'));

    const { edges } = await getGraph(page);
    expect(edges).toEqual([
      expect.objectContaining({
        source: { node: op, port: 'out' },
        target: { node: out, port: 'in' },
      }),
    ]);
    await expect(page.locator('.react-flow__edge-path.typed-edge.port-audio')).toHaveCount(1);
  });

  test('draws parameter modulation edges dashed', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const mod = await addNode(page, 'constant');
    await dragWire(page, handle(page, mod, 'out', 'source'), handle(page, op, 'level', 'target'));
    await expect(page.locator('.typed-edge.is-modulation.port-control')).toHaveCount(1);
    expect((await getGraph(page)).edges[0]?.amount).toBe(1);
  });

  test('refuses incompatible connections and explains why', async ({ page }) => {
    const kbd = await addNode(page, 'voices');
    const out = await nodeId(page, 'output');
    // Voices arrives with its Keyboard already wired in.
    const before = (await getGraph(page)).edges;
    expect(before).toHaveLength(1);
    await dragWire(page, handle(page, kbd, 'gate', 'source'), handle(page, out, 'in', 'target'), {
      release: false,
    });
    await expect(page.getByTestId('connection-error')).toHaveText(
      "Gate outputs can't connect to audio inputs.",
    );
    await expect(page.locator('.connection-line.is-invalid')).toBeVisible();
    await page.mouse.up();

    expect((await getGraph(page)).edges).toEqual(before);
    await expect(page.getByTestId('connection-error')).toBeHidden();
  });

  test('refuses loops unless they pass through a feedback input', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const gain = await addNode(page, 'gain');
    await dragWire(page, handle(page, op, 'out', 'source'), handle(page, gain, 'in', 'target'));

    await dragWire(page, handle(page, gain, 'out', 'source'), handle(page, op, 'fm', 'target'), {
      release: false,
    });
    await expect(page.getByTestId('connection-error')).toContainText('loop');
    await page.mouse.up();
    expect((await getGraph(page)).edges).toHaveLength(1);

    await dragWire(
      page,
      handle(page, gain, 'out', 'source'),
      handle(page, op, 'feedback', 'target'),
    );
    expect((await getGraph(page)).edges).toHaveLength(2);
  });
});

test.describe('deleting', () => {
  test('deletes a selected edge and then a selected node with the keyboard', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const mod = await addNode(page, 'constant');
    const out = await nodeId(page, 'output');
    await dragWire(page, handle(page, op, 'out', 'source'), handle(page, out, 'in', 'target'));
    await dragWire(page, handle(page, mod, 'out', 'source'), handle(page, op, 'level', 'target'));
    const [audioEdge] = (await getGraph(page)).edges;

    await page
      .getByTestId(`rf__edge-${audioEdge!.id}`)
      .locator('.react-flow__edge-interaction')
      .click();
    await page.keyboard.press('Delete');
    await expect.poll(async () => (await getGraph(page)).edges.length).toBe(1);

    await nodeEl(page, op).locator('.synth-node-header').click();
    await page.keyboard.press('Backspace');
    await expect(nodeEl(page, op)).toHaveCount(0);
    expect(await getGraph(page)).toMatchObject({ edges: [] });
    expect(await nodeIds(page, 'constant')).toEqual([mod]);
  });
});

test.describe('canvas', () => {
  test('snaps dragged nodes to the grid, and moves freely when snapping is off', async ({
    page,
  }) => {
    const gain = await addNode(page, 'gain');
    await dragNode(page, gain, 37, 23);
    const snapped = await nodePosition(page, gain);
    expect(snapped.x % 16).toBe(0);
    expect(snapped.y % 16).toBe(0);

    await page.getByTestId('toggle-snap').click();
    await expect(page.getByTestId('toggle-snap')).toHaveAttribute('aria-pressed', 'false');
    await dragNode(page, gain, 37, 23);
    const free = await nodePosition(page, gain);
    // React Flow measures from where the drag threshold was crossed, so allow a few px.
    expect(free.x - snapped.x).toBeGreaterThan(30);
    expect(free.x - snapped.x).toBeLessThanOrEqual(37);
    expect(free.y - snapped.y).toBeGreaterThan(16);
    expect(free.y - snapped.y).toBeLessThanOrEqual(23);
    expect(free.x % 16 !== 0 || free.y % 16 !== 0).toBe(true);
  });

  test('shows a minimap that can be toggled', async ({ page }) => {
    const minimap = page.locator('.react-flow__minimap');
    await expect(minimap).toBeVisible();
    await page.getByTestId('toggle-minimap').click();
    await expect(minimap).toBeHidden();
    await runCommand(page, 'toggle minimap');
    await expect(minimap).toBeVisible();
  });

  test('edits a parameter with an inline knob without moving the node', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const before = await nodePosition(page, op);
    const knob = page.getByRole('slider', { name: 'Operator Level' });
    const box = (await knob.boundingBox())!;
    await page.mouse.move(box.x + 8, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 8, box.y + box.height / 2 + 30, { steps: 5 });
    await page.mouse.up();

    const node = (await getGraph(page)).nodes.find((n) => n.id === op)!;
    expect(node.params['level']).toBeCloseTo(0.8, 2);
    expect(node.position).toEqual(before);
    await expect(knob).toHaveAttribute('aria-valuetext', '0.80');
  });

  test('edits enum params and comment text inline', async ({ page }) => {
    const op = await addNode(page, 'operator');
    await page.getByRole('combobox', { name: 'Operator Wave' }).selectOption('square');
    const note = await addNode(page, 'comment');
    await nodeEl(page, note).getByRole('textbox', { name: 'Comment text' }).fill('Carrier');

    const { nodes } = await getGraph(page);
    expect(nodes.find((n) => n.id === op)?.params['waveform']).toBe('square');
    expect(nodes.find((n) => n.id === note)?.data).toEqual({ text: 'Carrier' });
  });

  test('keeps a separate graph per tab', async ({ page }) => {
    await addNode(page, 'operator');
    await page.getByTestId('new-tab').click();
    await expect(page.locator('.react-flow__node')).toHaveCount(1);
    expect(await nodeIds(page, 'operator')).toEqual([]);

    await page.getByRole('tab', { name: 'Untitled patch', exact: true }).click();
    await expect(page.locator('.react-flow__node')).toHaveCount(2);
    expect(await nodeIds(page, 'operator')).toHaveLength(1);
  });
});

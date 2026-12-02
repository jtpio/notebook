// Copyright (c) Jupyter Development Team.
// Distributed under the terms of the Modified BSD License.

import path from 'path';

import { expect } from '@jupyterlab/galata';

import { Page } from '@playwright/test';

import { test } from './fixtures';

import { waitForKernelReady } from './utils';

const NOTEBOOK = 'simple_toc.ipynb';

const LEFT_PANEL = 'View>Left Sidebar>Show Table of Contents';

const RIGHT_PANEL = 'View>Right Sidebar>Show Notebook Tools';

/**
 * The header, the toolbar and the notebook, which must stay aligned.
 */
const CONTENT = [
  '#top-panel',
  '#menu-panel',
  '.jp-NotebookPanel-toolbar',
  '.jp-WindowedPanel-viewport',
];

/**
 * Get the left and right edges of the given elements.
 */
async function getEdges(page: Page, selectors = CONTENT): Promise<number[][]> {
  const edges = [];
  for (const selector of selectors) {
    const box = (await page.locator(selector).boundingBox())!;
    edges.push([box.x, box.x + box.width]);
  }
  return edges;
}

test.use({ autoGoto: false });

test.describe('Side panels', () => {
  test.beforeEach(async ({ page, tmpPath }) => {
    await page.contents.uploadFile(
      path.resolve(__dirname, `./notebooks/${NOTEBOOK}`),
      `${tmpPath}/${NOTEBOOK}`
    );
    await page.goto(`notebooks/${tmpPath}/${NOTEBOOK}`);
    await waitForKernelReady(page);
  });

  test.describe('Wide window', () => {
    test.use({ viewport: { width: 1920, height: 1080 } });

    test('The panels should open beside the content without moving it', async ({
      page,
    }) => {
      const edges = await getEdges(page);

      await page.menu.clickMenuItem(LEFT_PANEL);
      await page.menu.clickMenuItem(RIGHT_PANEL);
      await expect(page.locator('#jp-left-stack')).toBeVisible();
      await expect(page.locator('#jp-right-stack')).toBeVisible();

      expect(await getEdges(page)).toEqual(edges);
    });
  });

  test.describe('Narrow window', () => {
    test.use({ viewport: { width: 1280, height: 720 } });

    test('The header should stay aligned with the content pushed by a panel', async ({
      page,
    }) => {
      const edges = await getEdges(page);

      await page.menu.clickMenuItem(LEFT_PANEL);
      const panel = page.locator('#jp-left-stack');
      await expect(panel).toBeVisible();
      const { width } = (await panel.boundingBox())!;

      // The left edges all follow the panel, the right edges do not move.
      expect(await getEdges(page)).toEqual(
        edges.map(([, right]) => [width, right])
      );

      await panel.getByTitle('Collapse left side panel').click();
      await expect(panel).toBeHidden();
      expect(await getEdges(page)).toEqual(edges);
    });

    for (const side of ['left', 'right'] as const) {
      test(`The ${side} panel should be resizable`, async ({ page }) => {
        await page.menu.clickMenuItem(
          side === 'left' ? LEFT_PANEL : RIGHT_PANEL
        );
        const panel = page.locator(`#jp-${side}-stack`);
        const handle = panel.getByRole('separator');
        await expect(panel).toBeVisible();
        const { width } = (await panel.boundingBox())!;

        // Drag the handle 100px towards the content.
        const box = (await handle.boundingBox())!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + (side === 'left' ? 100 : -100), y, {
          steps: 5,
        });
        await page.mouse.up();

        // The content follows the edge of the panel.
        const resized = (await panel.boundingBox())!;
        expect(resized.width).toBe(width + 100);
        const edges = await getEdges(page);
        if (side === 'left') {
          expect(edges.map(([left]) => left)).toEqual(
            CONTENT.map(() => resized.x + resized.width)
          );
        } else {
          expect(edges.map(([, right]) => right)).toEqual(
            CONTENT.map(() => resized.x)
          );
        }

        await handle.dblclick();
        expect((await panel.boundingBox())!.width).toBe(width);
      });
    }

    test('The panel should be resizable with the keyboard', async ({
      page,
    }) => {
      await page.menu.clickMenuItem(LEFT_PANEL);
      const handle = page.getByRole('separator', {
        name: 'Resize left side panel',
      });
      await expect(handle).toHaveAttribute('aria-valuenow', '256');

      await handle.press('ArrowRight');
      await expect(handle).toHaveAttribute('aria-valuenow', '264');

      await handle.press('Shift+ArrowLeft');
      await expect(handle).toHaveAttribute('aria-valuenow', '232');

      await handle.press('Home');
      await expect(handle).toHaveAttribute('aria-valuenow', '180');
    });

    test('The widest panel should leave room for the content', async ({
      page,
    }) => {
      const toolbar = page.locator('.jp-NotebookPanel-toolbar');
      const opener = toolbar.locator('.jp-Toolbar-responsive-opener');
      await expect(opener).toBeHidden();

      await page.menu.clickMenuItem(LEFT_PANEL);
      await page
        .getByRole('separator', { name: 'Resize left side panel' })
        .press('End');

      // The toolbar moves the items it has no room for to its overflow menu.
      await expect(opener).toBeVisible();
      expect((await toolbar.boundingBox())!.width).toBe(520);
    });

    test('The search box should open beside the right panel', async ({
      page,
    }) => {
      await page.menu.clickMenuItem(RIGHT_PANEL);
      const panel = page.locator('#jp-right-stack');
      await expect(panel).toBeVisible();

      await page.menu.clickMenuItem('Edit>Find…');
      const search = page.locator('.jp-DocumentSearch-overlay');
      await expect(search).toBeVisible();

      const { x, width } = (await search.boundingBox())!;
      expect(x + width).toBe((await panel.boundingBox())!.x);
    });
  });

  test.describe('Small window', () => {
    test.use({ viewport: { width: 800, height: 720 } });

    test('Two panels should overlay the content without moving it', async ({
      page,
    }) => {
      const edges = await getEdges(page);

      await page.menu.clickMenuItem(LEFT_PANEL);
      await page.menu.clickMenuItem(RIGHT_PANEL);
      await expect(page.locator('#jp-left-stack')).toBeVisible();
      await expect(page.locator('#jp-right-stack')).toBeVisible();

      expect(await getEdges(page)).toEqual(edges);
    });
  });

  test.describe('Mobile', () => {
    test.use({ viewport: { width: 524, height: 800 } });

    test('The panels should overlay the content without moving it', async ({
      page,
    }) => {
      // The header is hidden on mobile.
      const content = CONTENT.slice(1);
      const edges = await getEdges(page, content);

      await page.menu.clickMenuItem(LEFT_PANEL);
      await expect(page.locator('#jp-left-stack')).toBeVisible();

      expect(await getEdges(page, content)).toEqual(edges);
    });
  });
});

test.describe('Side panels on the tree page', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('The header should stay aligned with the file browser pushed by a panel', async ({
    page,
    tmpPath,
  }) => {
    await page.goto(`tree/${tmpPath}`);
    const content = ['#top-panel', '#menu-panel', '#main-panel'];
    const edges = await getEdges(page, content);

    await page.menu.clickMenuItem('View>Left Sidebar>Show Extension Manager');
    const panel = page.locator('#jp-left-stack');
    await expect(panel).toBeVisible();
    const { width } = (await panel.boundingBox())!;

    expect(await getEdges(page, content)).toEqual(
      edges.map(([, right]) => [width, right])
    );
  });
});

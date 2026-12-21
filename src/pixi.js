import { BatchRenderer, Renderer } from '@pixi/core';
import { InteractionManager } from '@pixi/interaction';
import { Loader } from '@pixi/loaders';
import { SpritesheetLoader } from '@pixi/spritesheet';
import { Application } from '@pixi/app';
import { TickerPlugin } from '@pixi/ticker';
import { ColorMatrixFilter } from '@pixi/filter-color-matrix';

export * from '@pixi/constants';
export * from '@pixi/settings';
export * from '@pixi/math';
export * from '@pixi/display';
export * from '@pixi/sprite';
export * from '@pixi/sprite-animated';
export * from '@pixi/graphics';
export * from '@pixi/core';
export * from '@pixi/app';
export * from '@pixi/ticker';
export * from '@pixi/loaders';
export * from '@pixi/spritesheet';

Renderer.registerPlugin('batch', BatchRenderer);
Renderer.registerPlugin('interaction', InteractionManager);
Loader.registerPlugin(SpritesheetLoader);
Application.registerPlugin(TickerPlugin);

export const filters = {
    ColorMatrixFilter,
};

import * as chai from 'chai';
let assert = chai.assert;

import TextCanvas from '../src/styles/text/text_canvas';
import Texture from '../src/gl/texture';
import Task from '../src/utils/task';

describe('TextCanvas', () => {

    it('is drawn by the CPU, so the time of drawing a text counts in the limit per frame', () => {
        const attributes = new TextCanvas().context.getContextAttributes();
        assert.isTrue(attributes.willReadFrequently);
    });

    describe('.rasterize()', () => {

        beforeEach(() => {
            sinon.stub(Texture, 'create');
            sinon.stub(Texture, 'retain');
        });

        afterEach(() => {
            sinon.restore();
        });

        it('continues with the next texture in the next frame when the time is up', async () => {
            const canvas = new TextCanvas();
            const textures = [{ texture_size: [8, 8] }, { texture_size: [8, 8] }];
            const should_continue = sinon.stub(Task, 'shouldContinue').returns(false);

            let names;
            canvas.rasterize({}, textures, 'tile', 'labels-', {}).then(n => names = n);
            const task = Task.queue.find(t => t.tile_id === 'tile');
            if (!Texture.create.called) {
                task.run(task); // the frame's time was already up when the task was added
            }
            assert.equal(Texture.create.callCount, 1);

            should_continue.returns(true);
            task.run(task);
            await Promise.resolve();
            await Promise.resolve();
            assert.equal(Texture.create.callCount, 2);
            assert.deepEqual(names, ['labels-0', 'labels-1']);
            assert.notInclude(Task.queue, task);
        });

        it('waits while the user zooms, not while they pan, then with less time per frame', () => {
            const canvas = new TextCanvas();
            const state = Task.state;
            try {
                Task.setState({ user_moving_view: true, user_zooming_view: true });
                canvas.rasterize({}, [{ texture_size: [8, 8] }], 'tile', 'labels-', {});
                const task = Task.queue.find(t => t.tile_id === 'tile');
                Task.process(task);
                assert.isFalse(Texture.create.called);

                Task.setState({ user_moving_view: true, user_zooming_view: false });
                assert.equal(Task.frameTime(), Task.moving_max_time);
                Task.process(task);
                assert.isTrue(Texture.create.called);
                assert.notInclude(Task.queue, task);

                Task.setState({ user_moving_view: false, user_zooming_view: false });
                assert.equal(Task.frameTime(), Task.max_time);
            }
            finally {
                Task.setState(state);
            }
        });

    });

});

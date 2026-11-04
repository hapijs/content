import { describe, expectTypeOf, it } from 'vitest';

import * as Content from '../src/index.js';

describe('typings', () => {
    describe('type()', () => {
        it('returns the parsed content type', () => {
            const parsed = Content.type('multipart/form-data; charset=utf-8; boundary=abc');

            expectTypeOf(parsed).toEqualTypeOf<Content.ContentType>();
            expectTypeOf(parsed.mime).toBeString();
            expectTypeOf(parsed.charset).toEqualTypeOf<string | undefined>();
            expectTypeOf(parsed.boundary).toEqualTypeOf<string | undefined>();
        });

        it('invalid calls rejected', () => {
            try {
                // @ts-expect-error header is required
                Content.type();
            } catch {}

            try {
                // @ts-expect-error header must be a string
                Content.type(42);
            } catch {}
        });
    });

    describe('disposition()', () => {
        it('returns the parsed parameters', () => {
            const parsed = Content.disposition('form-data; name="file"; filename=file.jpg');

            expectTypeOf(parsed).toEqualTypeOf<Content.ContentDisposition>();
            expectTypeOf(parsed.name).toBeString();
            expectTypeOf(parsed.filename).toEqualTypeOf<string | undefined>();
            expectTypeOf(parsed.size).toEqualTypeOf<string | undefined>();
        });

        it('invalid calls rejected', () => {
            try {
                // @ts-expect-error header is required
                Content.disposition();
            } catch {}

            try {
                // @ts-expect-error header must be a string
                Content.disposition(42);
            } catch {}
        });
    });
});

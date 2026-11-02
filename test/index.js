import { describe, expect, it } from 'vitest';

import * as Content from '../src/index.mjs';

describe('type()', () => {
    it('parses header', () => {
        const type = Content.type('application/json; some=property; and="another"');
        expect(type.mime).toEqual('application/json');
        expect(type.boundary).toBeUndefined();
    });

    it('parses header (only type)', () => {
        const type = Content.type('application/json');
        expect(type.mime).toEqual('application/json');
        expect(type.boundary).toBeUndefined();
    });

    it('parses header (boundary without multipart)', () => {
        const type = Content.type('application/json; boundary=abcdefghijklm');
        expect(type.mime).toEqual('application/json');
        expect(type.boundary).toBeUndefined();
    });

    it('parses header (boundary)', () => {
        const type = Content.type('multipart/form-data; boundary=abcdefghijklm');
        expect(type.mime).toEqual('multipart/form-data');
        expect(type.boundary).toEqual('abcdefghijklm');
    });

    it('parses header (quoted boundary)', () => {
        const type = Content.type('multipart/form-data; boundary="abcdefghijklm"');
        expect(type.mime).toEqual('multipart/form-data');
        expect(type.boundary).toEqual('abcdefghijklm');
    });

    it('parses header (charset)', () => {
        const type = Content.type('application/json; charset=utf-8');
        expect(type.mime).toEqual('application/json');
        expect(type.charset).toEqual('utf-8');
    });

    it('parses header (quoted charset)', () => {
        const type = Content.type('application/json; charset="iso-8859-1"');
        expect(type.mime).toEqual('application/json');
        expect(type.charset).toEqual('iso-8859-1');
    });

    it('parses header (charset and boundary)', () => {
        const type = Content.type('multipart/form-data; charset=utf-8; boundary=abcdefghijklm');
        expect(type.mime).toEqual('multipart/form-data');
        expect(type.charset).toEqual('utf-8');
        expect(type.boundary).toEqual('abcdefghijklm');
    });

    it('parses header (boundary and charset)', () => {
        const type = Content.type('multipart/form-data; boundary=abcdefghijklm; charset=utf-8');
        expect(type.mime).toEqual('multipart/form-data');
        expect(type.charset).toEqual('utf-8');
        expect(type.boundary).toEqual('abcdefghijklm');
    });

    it('parses header (uppercase)', () => {
        const type = Content.type('TEXT/HTML; CHARSET=EUC-KR');
        expect(type.mime).toEqual('text/html');
        expect(type.charset).toEqual('euc-kr');
    });

    it('handles large number of OWS', () => {
        const now = Date.now();
        Content.type(`l/h ; ${new Array(80000).join(' ')}"`);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('errors on missing header', () => {
        expect(() => Content.type()).toThrow(/^Invalid content-type header$/);
    });

    it('errors on invalid header', () => {
        expect(() => Content.type('application; some')).toThrow(/^Invalid content-type header$/);
    });

    it('errors on multipart missing boundary', () => {
        expect(() => Content.type('multipart/form-data')).toThrow(
            /^Invalid content-type header: multipart missing boundary$/,
        );
    });

    it('errors on multipart missing boundary (other params)', () => {
        expect(() => Content.type('multipart/form-data; some=thing')).toThrow(
            /^Invalid content-type header: multipart missing boundary$/,
        );
    });

    it('handles multiple boundary params', () => {
        const header = `multipart/form-data ${new Array(80000).join(';boundary=#')}`;
        const now = Date.now();
        expect(() => Content.type(header)).toThrow(/^Invalid content-type header: duplicate parameter$/);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles multiple charset params', () => {
        const header = `text/plain ${new Array(80000).join(';charset=utf-8')}`;
        const now = Date.now();
        expect(() => Content.type(header)).toThrow(/^Invalid content-type header: duplicate parameter$/);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles trailing newline in content-type without backtracking', () => {
        const header = 'a/b' + 'c'.repeat(50000) + '\n';
        const now = Date.now();
        expect(() => Content.type(header)).toThrow(/^Invalid content-type header$/);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('errors on content-type with embedded newline', () => {
        expect(() => Content.type('application/json\n; charset=utf-8')).toThrow(/^Invalid content-type header$/);
    });

    it('errors on duplicate charset parameter', () => {
        expect(() => Content.type('text/plain; charset=utf-8; charset=ascii')).toThrow(
            /^Invalid content-type header: duplicate parameter$/,
        );
    });

    it('errors on duplicate boundary parameter', () => {
        expect(() => Content.type('multipart/form-data; boundary=abc; boundary=def')).toThrow(
            /^Invalid content-type header: duplicate parameter$/,
        );
    });

    it('errors on invalid token characters in type', () => {
        expect(() => Content.type('text/html\x00')).toThrow(/^Invalid content-type header$/);
    });

    it('errors on invalid token characters in subtype', () => {
        expect(() => Content.type('text/<html>')).toThrow(/^Invalid content-type header$/);
    });
});

describe('disposition()', () => {
    it('parses header', () => {
        const header = 'form-data; name="file"; filename=file.jpg';

        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'file.jpg' });
    });

    it('parses header (empty filename)', () => {
        const header = 'form-data; name="file"; filename=""';

        expect(Content.disposition(header)).toEqual({ name: 'file', filename: '' });
    });

    it('parses header (filename with quotes)', () => {
        const header = 'form-data; name="file"; filename="fi\'l\'e.jpg"';

        expect(Content.disposition(header)).toEqual({ name: 'file', filename: "fi'l'e.jpg" });
    });

    it('handles language filename', () => {
        const header = 'form-data; name="file"; filename*=utf-8\'en\'with%20space';

        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'with space' });
    });

    it('handles large number of OWS', () => {
        const now = Date.now();
        const header = `form-data; x; ${new Array(5000).join(' ')};`;
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header missing name parameter$/,
        );
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles trailing newline in content-disposition without backtracking', () => {
        const header = 'form-data;' + ' '.repeat(50000) + '\n';
        const now = Date.now();
        expect(() => Content.disposition(header)).toThrow(/^Invalid content-disposition header format$/);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('errors on invalid language filename', () => {
        const header = 'form-data; name="file"; filename*=steve';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on invalid format', () => {
        const header = 'steve';
        expect(() => Content.disposition(header)).toThrow(/^Invalid content-disposition header format$/);
    });

    it('errors on missing header', () => {
        expect(() => Content.disposition('')).toThrow(/^Missing content-disposition header$/);
    });

    it('errors on missing parameters', () => {
        const header = 'form-data';
        expect(() => Content.disposition(header)).toThrow(/^Invalid content-disposition header missing parameters$/);
    });

    it('errors on missing language value', () => {
        const header = 'form-data; name="file"; filename*=';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on invalid percent encoded language value', () => {
        const header = 'form-data; name="file"; filename*=utf-8\'en\'with%vxspace';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on missing name', () => {
        const header = 'form-data; filename=x';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header missing name parameter$/,
        );
    });

    it('errors on __proto__ param', () => {
        const header = 'form-data; name="file"; filename=file.jpg; __proto__=x';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on __proto__ name param value', () => {
        const header = 'form-data; name="__proto__"; filename=file.jpg';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('handles ReDoS exploit (polynomial backtracking via crafted commas and spaces)', () => {
        const N = 4000;
        const header = 'form-data;' + '=' + ','.repeat(N) + '"=' + ' '.repeat(N) + '= "';
        const now = Date.now();
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header missing name parameter$/,
        );
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles ReDoS exploit (quadratic backtracking via long parameter without equals)', () => {
        const header = `form-data; name="f"; ${'a'.repeat(64000)}`;
        const now = Date.now();
        expect(Content.disposition(header)).toEqual({ name: 'f' });
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles ReDoS exploit (quadratic backtracking via long parameter without equals before other parameters)', () => {
        const header = `form-data; ${'a'.repeat(64000)}; name="f"; filename=file.jpg`;
        const now = Date.now();
        expect(Content.disposition(header)).toEqual({ name: 'f', filename: 'file.jpg' });
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles large number of spaces around equals', () => {
        const now = Date.now();
        const header = `form-data; name${' '.repeat(10000)}=${' '.repeat(10000)}file`;
        Content.disposition(header);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('handles large number of parameters', () => {
        const params = Array.from({ length: 1000 }, (_, i) => `p${i}=v${i}`).join('; ');
        const header = `form-data; name="file"; ${params}`;
        const now = Date.now();
        Content.disposition(header);
        expect(Date.now() - now).toBeLessThan(100);
    });

    it('parses header with spaces around equals', () => {
        const header = 'form-data; name = "file" ; filename = file.jpg';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'file.jpg' });
    });

    it('parses header with empty token value', () => {
        const header = 'form-data; name="file"; filename=';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: '' });
    });

    it('parses header with multiple parameters', () => {
        const header = 'form-data; name="file"; filename="test.jpg"; size=1234';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg', size: '1234' });
    });

    it('parses header with ext-value and regular params', () => {
        const header = 'form-data; name="file"; filename*=utf-8\'en\'my%20file.jpg; size=999';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'my file.jpg', size: '999' });
    });

    it('parses header with no trailing semicolon', () => {
        const header = 'form-data; name="file"; filename=test.jpg';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with trailing semicolon', () => {
        const header = 'form-data; name="file"; filename=test.jpg;';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with extra whitespace between params', () => {
        const header = 'form-data;   name="file"  ;   filename=test.jpg  ;  size=100';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg', size: '100' });
    });

    it('parses header with hyphenated parameter name', () => {
        const header = 'form-data; name="file"; file-name=test.jpg';
        expect(Content.disposition(header)).toEqual({ name: 'file', 'file-name': 'test.jpg' });
    });

    it('parses header with dotted parameter name', () => {
        const header = 'form-data; name="file"; file.name=test.jpg';
        expect(Content.disposition(header)).toEqual({ name: 'file', 'file.name': 'test.jpg' });
    });

    it('parses header with ext-value without language tag', () => {
        const header = 'form-data; name="file"; filename*=utf-8\'\'my%20file.jpg';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'my file.jpg' });
    });

    it('parses params even when followed by non-param garbage', () => {
        const header = 'form-data; name="file"; filename=test.jpg GARBAGE';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg' });
    });

    it('parses params when a key without value follows', () => {
        const header = 'form-data; name="file"; filename=test.jpg; notaparam';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with trailing whitespace after last param', () => {
        const header = 'form-data; name="file"; filename=test.jpg  ';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with trailing whitespace after last quoted param', () => {
        const header = 'form-data; name="file"; filename="test.jpg"  ';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'test.jpg' });
    });

    it('errors on constructor param', () => {
        const header = 'form-data; name="file"; constructor=test';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on toString param', () => {
        const header = 'form-data; name="file"; toString=test';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('handles single quote in ext-value', () => {
        const header = "form-data; name=\"file\"; filename*=utf-8'en'it's%20here.php";
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: "it's here.php" });
    });

    it('errors on duplicate parameter names', () => {
        const header = 'form-data; name="file"; filename="safe.txt"; filename="shell.php"';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('allows ext-value to override filename parameter', () => {
        const header = 'form-data; name="file"; filename="fallback.jpg"; filename*=utf-8\'\'extended.jpg';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'extended.jpg' });
    });

    it('keeps ext-value when filename parameter follows', () => {
        const header = 'form-data; name="file"; filename*=utf-8\'\'extended.jpg; filename="fallback.jpg"';
        expect(Content.disposition(header)).toEqual({ name: 'file', filename: 'extended.jpg' });
    });

    it('errors on duplicate ext-value parameters', () => {
        const header = "form-data; name=\"file\"; filename*=utf-8''a.jpg; filename*=utf-8''b.jpg";
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on duplicate even when ext-value override is present', () => {
        const header = 'form-data; name="avatar"; name*=utf-8\'\'admin; filename="safe.txt"; filename="shell.php"';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });

    it('errors on duplicate name parameters', () => {
        const header = 'form-data; name="avatar"; name="admin"';
        expect(() => Content.disposition(header)).toThrow(
            /^Invalid content-disposition header format includes invalid parameters$/,
        );
    });
});

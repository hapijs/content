'use strict';

const Code = require('@hapi/code');
const Lab = require('@hapi/lab');
const Content = require('..');


const internals = {};


const { describe, it } = exports.lab = Lab.script();
const expect = Code.expect;


describe('type()', () => {

    it('parses header', () => {

        const type = Content.type('application/json; some=property; and="another"');
        expect(type.mime).to.equal('application/json');
        expect(type.boundary).to.not.exist();
    });

    it('parses header (only type)', () => {

        const type = Content.type('application/json');
        expect(type.mime).to.equal('application/json');
        expect(type.boundary).to.not.exist();
    });

    it('parses header (boundary without multipart)', () => {

        const type = Content.type('application/json; boundary=abcdefghijklm');
        expect(type.mime).to.equal('application/json');
        expect(type.boundary).to.not.exist();
    });

    it('parses header (boundary)', () => {

        const type = Content.type('multipart/form-data; boundary=abcdefghijklm');
        expect(type.mime).to.equal('multipart/form-data');
        expect(type.boundary).to.equal('abcdefghijklm');
    });

    it('parses header (quoted boundary)', () => {

        const type = Content.type('multipart/form-data; boundary="abcdefghijklm"');
        expect(type.mime).to.equal('multipart/form-data');
        expect(type.boundary).to.equal('abcdefghijklm');
    });

    it('parses header (charset)', () => {

        const type = Content.type('application/json; charset=utf-8');
        expect(type.mime).to.equal('application/json');
        expect(type.charset).to.equal('utf-8');
    });

    it('parses header (quoted charset)', () => {

        const type = Content.type('application/json; charset="iso-8859-1"');
        expect(type.mime).to.equal('application/json');
        expect(type.charset).to.equal('iso-8859-1');
    });

    it('parses header (charset and boundary)', () => {

        const type = Content.type('multipart/form-data; charset=utf-8; boundary=abcdefghijklm');
        expect(type.mime).to.equal('multipart/form-data');
        expect(type.charset).to.equal('utf-8');
        expect(type.boundary).to.equal('abcdefghijklm');
    });

    it('parses header (boundary and charset)', () => {

        const type = Content.type('multipart/form-data; boundary=abcdefghijklm; charset=utf-8');
        expect(type.mime).to.equal('multipart/form-data');
        expect(type.charset).to.equal('utf-8');
        expect(type.boundary).to.equal('abcdefghijklm');
    });

    it('parses header (uppercase)', () => {

        const type = Content.type('TEXT/HTML; CHARSET=EUC-KR');
        expect(type.mime).to.equal('text/html');
        expect(type.charset).to.equal('euc-kr');
    });

    it('handles large number of OWS', () => {

        const now = Date.now();
        Content.type(`l/h ; ${new Array(80000).join(' ')}"`);
        expect(Date.now() - now).to.be.below(100);
    });

    it('errors on missing header', () => {

        expect(() => Content.type()).to.throw('Invalid content-type header');
    });

    it('errors on invalid header', () => {

        expect(() => Content.type('application; some')).to.throw('Invalid content-type header');
    });

    it('errors on multipart missing boundary', () => {

        expect(() => Content.type('multipart/form-data')).to.throw('Invalid content-type header: multipart missing boundary');
    });

    it('errors on multipart missing boundary (other params)', () => {

        expect(() => Content.type('multipart/form-data; some=thing')).to.throw('Invalid content-type header: multipart missing boundary');
    });

    it('handles multiple boundary params', () => {

        const header = `multipart/form-data ${new Array(80000).join(';boundary=#')}`;
        const now = Date.now();
        expect(() => Content.type(header)).to.throw('Invalid content-type header: duplicate parameter');
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles multiple charset params', () => {

        const header = `text/plain ${new Array(80000).join(';charset=utf-8')}`;
        const now = Date.now();
        expect(() => Content.type(header)).to.throw('Invalid content-type header: duplicate parameter');
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles trailing newline in content-type without backtracking', () => {

        const header = 'a/b' + 'c'.repeat(50000) + '\n';
        const now = Date.now();
        expect(() => Content.type(header)).to.throw('Invalid content-type header');
        expect(Date.now() - now).to.be.below(100);
    });

    it('errors on content-type with embedded newline', () => {

        expect(() => Content.type('application/json\n; charset=utf-8')).to.throw('Invalid content-type header');
    });

    it('errors on duplicate charset parameter', () => {

        expect(() => Content.type('text/plain; charset=utf-8; charset=ascii')).to.throw('Invalid content-type header: duplicate parameter');
    });

    it('errors on duplicate boundary parameter', () => {

        expect(() => Content.type('multipart/form-data; boundary=abc; boundary=def')).to.throw('Invalid content-type header: duplicate parameter');
    });

    it('errors on invalid token characters in type', () => {

        expect(() => Content.type('text/html\x00')).to.throw('Invalid content-type header');
    });

    it('errors on invalid token characters in subtype', () => {

        expect(() => Content.type('text/<html>')).to.throw('Invalid content-type header');
    });
});

describe('disposition()', () => {

    it('parses header', () => {

        const header = 'form-data; name="file"; filename=file.jpg';

        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'file.jpg' });
    });

    it('parses header (empty filename)', () => {

        const header = 'form-data; name="file"; filename=""';

        expect(Content.disposition(header)).to.equal({ name: 'file', filename: '' });
    });

    it('parses header (filename with quotes)', () => {

        const header = 'form-data; name="file"; filename="fi\'l\'e.jpg"';

        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'fi\'l\'e.jpg' });
    });

    it('handles language filename', () => {

        const header = 'form-data; name="file"; filename*=utf-8\'en\'with%20space';

        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'with space' });
    });

    it('handles large number of OWS', () => {

        const now = Date.now();
        const header = `form-data; name=x; ${new Array(5000).join(' ')};`;
        expect(Content.disposition(header)).to.equal({ name: 'x' });
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles trailing newline in content-disposition without backtracking', () => {

        const header = 'form-data;' + ' '.repeat(50000) + '\n';
        const now = Date.now();
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format');
        expect(Date.now() - now).to.be.below(100);
    });

    it('errors on invalid language filename', () => {

        const header = 'form-data; name="file"; filename*=steve';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on invalid format', () => {

        const header = 'steve';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format');
    });

    it('errors on missing header', () => {

        expect(() => Content.disposition('')).to.throw('Missing content-disposition header');
    });

    it('errors on missing parameters', () => {

        const header = 'form-data';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header missing parameters');
    });

    it('errors on missing language value', () => {

        const header = 'form-data; name="file"; filename*=';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on invalid percent encoded language value', () => {

        const header = 'form-data; name="file"; filename*=utf-8\'en\'with%vxspace';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on missing name', () => {

        const header = 'form-data; filename=x';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header missing name parameter');
    });

    it('errors on __proto__ param', () => {

        const header = 'form-data; name="file"; filename=file.jpg; __proto__=x';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on __proto__ name param value', () => {

        const header = 'form-data; name="__proto__"; filename=file.jpg';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('handles ReDoS exploit (polynomial backtracking via crafted commas and spaces)', () => {

        const N = 4000;
        const header = 'form-data; name=x; a=' + ','.repeat(N) + '"=' + ' '.repeat(N) + '= "';
        const now = Date.now();
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles ReDoS exploit (quadratic backtracking via long parameter without equals)', () => {

        const header = `form-data; name="f"; ${'a'.repeat(64000)}`;
        const now = Date.now();
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles ReDoS exploit (quadratic backtracking via long parameter without equals before other parameters)', () => {

        const header = `form-data; ${'a'.repeat(64000)}; name="f"; filename=file.jpg`;
        const now = Date.now();
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles large number of spaces around equals', () => {

        const now = Date.now();
        const header = `form-data; name${' '.repeat(10000)}=${' '.repeat(10000)}file`;
        Content.disposition(header);
        expect(Date.now() - now).to.be.below(100);
    });

    it('handles large number of parameters', () => {

        const params = Array.from({ length: 1000 }, (_, i) => `p${i}=v${i}`).join('; ');
        const header = `form-data; name="file"; ${params}`;
        const now = Date.now();
        Content.disposition(header);
        expect(Date.now() - now).to.be.below(100);
    });

    it('parses header with spaces around equals', () => {

        const header = 'form-data; name = "file" ; filename = file.jpg';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'file.jpg' });
    });

    it('parses header with empty token value', () => {

        const header = 'form-data; name="file"; filename=';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: '' });
    });

    it('parses header with multiple parameters', () => {

        const header = 'form-data; name="file"; filename="test.jpg"; size=1234';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'test.jpg', size: '1234' });
    });

    it('parses header with ext-value and regular params', () => {

        const header = 'form-data; name="file"; filename*=utf-8\'en\'my%20file.jpg; size=999';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'my file.jpg', size: '999' });
    });

    it('parses header with no trailing semicolon', () => {

        const header = 'form-data; name="file"; filename=test.jpg';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with trailing semicolon', () => {

        const header = 'form-data; name="file"; filename=test.jpg;';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with extra whitespace between params', () => {

        const header = 'form-data;   name="file"  ;   filename=test.jpg  ;  size=100';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'test.jpg', size: '100' });
    });

    it('parses header with hyphenated parameter name', () => {

        const header = 'form-data; name="file"; file-name=test.jpg';
        expect(Content.disposition(header)).to.equal({ name: 'file', 'file-name': 'test.jpg' });
    });

    it('parses header with dotted parameter name', () => {

        const header = 'form-data; name="file"; file.name=test.jpg';
        expect(Content.disposition(header)).to.equal({ name: 'file', 'file.name': 'test.jpg' });
    });

    it('parses header with ext-value without language tag', () => {

        const header = 'form-data; name="file"; filename*=utf-8\'\'my%20file.jpg';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'my file.jpg' });
    });

    it('errors on params followed by non-param garbage', () => {

        const header = 'form-data; name="file"; filename=test.jpg GARBAGE';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on a key without value', () => {

        const header = 'form-data; name="file"; filename=test.jpg; notaparam';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('parses header with trailing whitespace after last param', () => {

        const header = 'form-data; name="file"; filename=test.jpg  ';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'test.jpg' });
    });

    it('parses header with trailing whitespace after last quoted param', () => {

        const header = 'form-data; name="file"; filename="test.jpg"  ';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'test.jpg' });
    });

    it('errors on constructor param', () => {

        const header = 'form-data; name="file"; constructor=test';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on toString param', () => {

        const header = 'form-data; name="file"; toString=test';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on toString ext-value param', () => {

        expect(() => Content.disposition('form-data; name="file"; toString*=utf-8\'\'test')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="file"; valueOf*=utf-8\'\'test; valueOf=test')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('handles single quote in ext-value', () => {

        const header = 'form-data; name="file"; filename*=utf-8\'en\'it\'s%20here.php';
        expect(Content.disposition(header)).to.equal({ name: 'file', filename: 'it\'s here.php' });
    });

    it('errors on duplicate parameter names', () => {

        const header = 'form-data; name="file"; filename="safe.txt"; filename="shell.php"';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('allows filename and ext-value parameters that agree', () => {

        expect(Content.disposition('form-data; name="file"; filename="a b.jpg"; filename*=utf-8\'\'a%20b.jpg')).to.equal({ name: 'file', filename: 'a b.jpg' });
        expect(Content.disposition('form-data; name="file"; filename*=utf-8\'\'a%20b.jpg; filename="a b.jpg"')).to.equal({ name: 'file', filename: 'a b.jpg' });
    });

    it('allows an encoded-word filename that agrees with the ext-value', () => {

        expect(Content.disposition('form-data; name=file; filename="=?utf-8?B?csOpc3Vtw6kucGRm?="; filename*=utf-8\'\'r%C3%A9sum%C3%A9.pdf')).to.equal({ name: 'file', filename: 'résumé.pdf' });
        expect(Content.disposition('form-data; name=file; filename*=utf-8\'\'r%C3%A9sum%C3%A9.pdf; filename="=?UTF-8?b?csOpc3Vtw6kucGRm?="')).to.equal({ name: 'file', filename: 'résumé.pdf' });
        expect(Content.disposition('form-data; name=file; filename="=?utf-8?B?c2FmZS50eHQ=?="')).to.equal({ name: 'file', filename: '=?utf-8?B?c2FmZS50eHQ=?=' });
        expect(() => Content.disposition('form-data; name=file; filename="=?utf-8?B?c2FmZS50eHQ=?="; filename*=utf-8\'\'shell.php')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="=?utf-8?B?X19wcm90b19f?="; name*=utf-8\'\'__proto__')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on filename and ext-value parameters that differ', () => {

        expect(() => Content.disposition('form-data; name="file"; filename="fallback.jpg"; filename*=utf-8\'\'extended.jpg')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="file"; filename*=utf-8\'\'extended.jpg; filename="fallback.jpg"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on duplicate ext-value parameters', () => {

        const header = 'form-data; name="file"; filename*=utf-8\'\'a.jpg; filename*=utf-8\'\'b.jpg';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on duplicate even when ext-value override is present', () => {

        const header = 'form-data; name="avatar"; name*=utf-8\'\'avatar; filename="safe.txt"; filename="shell.php"';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on duplicate name parameters', () => {

        const header = 'form-data; name="avatar"; name="admin"';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on case-variant duplicate filename parameters', () => {

        const header = 'form-data; name="f"; FILENAME="safe.txt"; filename="shell.php"';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on case-variant duplicate name parameters', () => {

        const header = 'form-data; Name="avatar"; name="admin"';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on case-variant duplicate ext-value parameters', () => {

        const header = 'form-data; name="f"; FILENAME*=utf-8\'\'safe.txt; filename*=utf-8\'\'shell.php';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on case-variant ext-value after filename parameter', () => {

        const header = 'form-data; name="f"; filename="fallback.jpg"; FILENAME*=utf-8\'\'extended.jpg';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on case-variant filename parameter after ext-value', () => {

        const header = 'form-data; name="f"; FILENAME*=utf-8\'\'extended.jpg; filename="fallback.jpg"';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('keeps the original parameter name casing', () => {

        const header = 'form-data; name="f"; FileName="a.txt"';
        expect(Content.disposition(header)).to.equal({ name: 'f', FileName: 'a.txt' });
    });

    it('errors on case-variant duplicate extension parameters', () => {

        const header = 'form-data; name="f"; foo=1; FOO=2';
        expect(() => Content.disposition(header)).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on duplicate filename parameters around an ext-value', () => {

        expect(() => Content.disposition('form-data; name="f"; filename*=utf-8\'\'a.txt; filename="a.txt"; filename="a.txt"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; filename="a.txt"; filename*=utf-8\'\'a.txt; filename="a.txt"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name*=utf-8\'\'a; name="a"; name="a"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on duplicate parameters without whitespace after the semicolon', () => {

        expect(() => Content.disposition('form-data; name="f";filename="safe.txt"; filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; filename="safe.txt";FILENAME="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; x=y;name="avatar"; name="admin"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('parses parameters without whitespace after the semicolon', () => {

        expect(Content.disposition('form-data; name=f;filename=a.txt')).to.equal({ name: 'f', filename: 'a.txt' });
        expect(Content.disposition('form-data; name="f";filename*=utf-8\'\'a.txt')).to.equal({ name: 'f', filename: 'a.txt' });
    });

    it('errors on parameters without a semicolon before them', () => {

        expect(() => Content.disposition('form-data; name="f" filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name=f filename*=utf-8\'\'shell.php')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on parameters with something between them and the semicolon', () => {

        expect(() => Content.disposition('form-data; name="f"; x filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; = filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; x*filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; x filename="shell.php"; name="f"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('does not end a quoted value on an escaped quote', () => {

        expect(Content.disposition('form-data; name="f"; filename="safe.txt"; x="\\"; filename*=UTF-8\'\'shell.php; y=\\""')).to.equal({ name: 'f', filename: 'safe.txt', x: '\\"; filename*=UTF-8\'\'shell.php; y=\\"' });
        expect(Content.disposition('form-data; name="f"; filename="a\\" b=c.txt"')).to.equal({ name: 'f', filename: 'a\\" b=c.txt' });
    });

    it('keeps backslashes in quoted values', () => {

        expect(Content.disposition('form-data; name="f"; filename="C:\\\\dir\\\\a b.txt"')).to.equal({ name: 'f', filename: 'C:\\\\dir\\\\a b.txt' });
        expect(Content.disposition('form-data; name="f"; filename="a\\b.txt"')).to.equal({ name: 'f', filename: 'a\\b.txt' });
    });

    it('parses a token value shaped like an ext-value', () => {

        expect(Content.disposition('form-data; name="f"; filename=utf-8\'\'photo.jpg')).to.equal({ name: 'f', filename: 'utf-8\'\'photo.jpg' });
        expect(Content.disposition('form-data; name=a\'b\'c')).to.equal({ name: 'a\'b\'c' });
        expect(() => Content.disposition('form-data; name="f"; filename=utf-8\'\'a"b')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on unterminated quoted values', () => {

        expect(() => Content.disposition('form-data; name="f"; filename="a\\"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; filename="a')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on parameter names that are not tokens', () => {

        expect(() => Content.disposition('form-data; name="f"; fılename="safe.txt"; filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; Key="x"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; ,filename="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; a/b="x"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('parses parameters with whitespace around the semicolon', () => {

        expect(Content.disposition('form-data; name="f" ; filename="a.txt"')).to.equal({ name: 'f', filename: 'a.txt' });
        expect(Content.disposition('form-data; name="f";\tfilename="a;b.txt"')).to.equal({ name: 'f', filename: 'a;b.txt' });
    });

    it('errors on text left after a value', () => {

        expect(() => Content.disposition('form-data; name="f"; filename=shell.php .txt')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; filename="shell.php".txt')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; filename="shell.php" .txt')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on a quoted string where a parameter is expected', () => {

        expect(() => Content.disposition('form-data; name="f"; "x; filename=shell.php; y"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; x="a""; filename=shell.php; y=""')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('errors on whitespace other than space and tab', () => {

        expect(() => Content.disposition('form-data; name="f"; filename ="shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition('form-data; name="f"; filename=\v"shell.php"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('parses whitespace around "=" and ";"', () => {

        expect(Content.disposition('form-data ;\tname = "f" ;  filename\t=\ta.txt ; ')).to.equal({ name: 'f', filename: 'a.txt' });
    });

    it('handles ReDoS exploit (whitespace around "=" before invalid text)', () => {

        const now = Date.now();
        expect(() => Content.disposition(`form-data; name${' '.repeat(64000)}=${' '.repeat(64000)}x y`)).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(() => Content.disposition(`form-data; name=${' '.repeat(64000)}"`)).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(Date.now() - now).to.be.below(100);
    });

    it('errors on a quoted ext-value', () => {

        expect(() => Content.disposition('form-data; name="f"; filename*="utf-8\'\'a.txt"')).to.throw('Invalid content-disposition header format includes invalid parameters');
    });

    it('handles ReDoS exploit (long run of semicolons)', () => {

        const now = Date.now();
        expect(Content.disposition(`form-data; name="f"; ${';'.repeat(64000)}`)).to.equal({ name: 'f' });
        expect(() => Content.disposition(`form-data; name="f"; ${'a;'.repeat(32000)}`)).to.throw('Invalid content-disposition header format includes invalid parameters');
        expect(Date.now() - now).to.be.below(100);
    });
});

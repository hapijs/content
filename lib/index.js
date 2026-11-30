'use strict';

const Boom = require('@hapi/boom');


const internals = {};


/*
    RFC 7231 Section 3.1.1.1

    media-type = type "/" subtype *( OWS ";" OWS parameter )
    type       = token
    subtype    = token
    parameter  = token "=" ( token / quoted-string )
*/

//                             1: type/subtype                                           2: params
internals.contentTypeRegex = /^([A-Za-z0-9!#$%&'*+.^_`|~-]+\/[A-Za-z0-9!#$%&'*+.^_`|~-]+)([ \t;][^\r\n]*)?$/;

//                                             1: "b"   2: b
internals.charsetParamRegex = /;\s*charset=(?:"([^"]+)"|([^;"\s]+))/i;

//                                               1: "b"   2: b
internals.boundaryParamRegex = /;\s*boundary=(?:"([^"]+)"|([^;"\s]+))/i;


exports.type = function (header) {

    if (!header) {
        throw Boom.badRequest('Invalid content-type header');
    }

    const match = header.match(internals.contentTypeRegex);
    if (!match) {
        throw Boom.badRequest('Invalid content-type header');
    }

    const result = {
        mime: match[1].toLowerCase()
    };

    const params = match[2];
    if (params) {
        const param = params.match(internals.charsetParamRegex);
        if (param) {
            result.charset = (param[1] || param[2]).toLowerCase();

            if (internals.charsetParamRegex.test(params.slice(param.index + param[0].length))) {
                throw Boom.badRequest('Invalid content-type header: duplicate parameter');
            }
        }
    }

    if (result.mime.indexOf('multipart/') === 0) {
        if (params) {
            const param = params.match(internals.boundaryParamRegex);
            if (param) {
                result.boundary = param[1] || param[2];

                if (internals.boundaryParamRegex.test(params.slice(param.index + param[0].length))) {
                    throw Boom.badRequest('Invalid content-type header: duplicate parameter');
                }
            }
        }

        if (!result.boundary) {
            throw Boom.badRequest('Invalid content-type header: multipart missing boundary');
        }
    }

    return result;
};


/*
    RFC 7578 Section 4.2 (https://www.rfc-editor.org/rfc/rfc7578#section-4.2), a part's header as defined in RFC 2183

    disposition      := "Content-Disposition" ":" disposition-type *(";" disposition-parm)    ; RFC 2183 Section 2
    disposition-type := "inline" / "attachment" / extension-token                             ; case-insensitive
    disposition-parm := filename-parm / ... / parameter
    filename-parm    := "filename" "=" value

    parameter        := attribute "=" value                                                   ; RFC 2045 Section 5.1
    attribute        := token                                                                 ; ALWAYS case-insensitive
    value            := token / quoted-string                                                 ; quoted-pair from RFC 822

    The spec doesn't say which of two repeated parameters wins, so we reject repeats. Senders must not use filename*
    (RFC 7578 Section 4.2), we still read it as an ext-value (RFC 8187 Section 3.2) when it agrees with filename.
*/


// Only space and tab are whitespace (RFC 822 Section 3.3), \s also matches the no-break space.

internals.contentDispositionRegex = /^[ \t]*form-data[ \t]*(?:;[ \t]*(\S.*))?$/i;

// charset'lang'value, we only keep the value
internals.extValueRegex = /^[^']+'[\w-]*'(.+)$/;

// .NET's MultipartFormDataContent sends a non-ASCII filename as an RFC 2047 encoded-word next to filename*

internals.encodedWordRegex = /^=\?utf-8\?b\?([a-z0-9+/]*={0,2})\?=$/i;

// Object.prototype names ("__proto__", "toString") read as already set on a plain object, so we reject them

internals.prototypeNames = new Set(Object.getOwnPropertyNames(Object.prototype));

exports.disposition = function (header) {

    if (!header) {
        throw Boom.badRequest('Missing content-disposition header');
    }

    const match = header.match(internals.contentDispositionRegex);
    if (!match) {
        throw Boom.badRequest('Invalid content-disposition header format');
    }

    const parameters = match[1];
    if (!parameters) {
        throw Boom.badRequest('Invalid content-disposition header missing parameters');
    }

    const result = {};
    const names = new Map();

    // We read parameters start to end and reject leftovers, otherwise skipped text is read as a value elsewhere. A name
    // is a token minus "*", a quoted value keeps its backslashes but \" doesn't end it (RFC 822 Section 3.3). Sticky and
    // declared here for a fresh lastIndex, the whitespace after a value stays in its alternative to avoid backtracking.

    //                           1: name                         2: *                 3: quoted                       4: token
    const regex = /[ \t]*(?:([!#$%&'+\-.0-9A-Z^_`a-z{|}~]+)(\*)?[ \t]*=[ \t]*(?:"((?:[^"\\]|\\.)*)"[ \t]*|([^; \t"]+)[ \t]*)?)?(?:;|$)/y;

    while (regex.lastIndex < parameters.length) {
        const param = regex.exec(parameters);
        if (param === null) {
            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        const [, name, star, quoted, token] = param;
        if (name === undefined) {
            continue;
        }

        if (internals.prototypeNames.has(name)) {
            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        // Names are case-insensitive (RFC 2045 Section 5.1), each can appear once plain and once as an ext-value ("*"
        // isn't a name character), with the same spelling since we keep the sender's casing

        const key = name.toLowerCase() + (star ? '*' : '');
        const pair = names.get(star ? key.slice(0, -1) : key + '*');
        if (names.has(key) ||
            pair !== undefined && pair !== name) {

            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        names.set(key, name);

        let value;

        if (star) {
            const ext = (token ?? '').match(internals.extValueRegex);
            if (!ext) {
                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }

            try {
                value = decodeURIComponent(ext[1]);
            }
            catch (err) {
                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }
        }
        else {
            value = quoted ?? token ?? '';
        }

        // Senders must not use filename* (RFC 7578 Section 4.2), so we only accept a pair that agrees, otherwise what we
        // read depends on which one we pick

        if (pair !== undefined) {
            const [regular, ext] = star ? [result[name], value] : [value, result[name]];
            const word = regular.match(internals.encodedWordRegex);
            if ((word ? Buffer.from(word[1], 'base64').toString() : regular) !== ext) {
                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }

            value = ext;
        }

        result[name] = value;
    }

    if (result.name === '__proto__') {
        throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
    }

    if (!result.name) {
        throw Boom.badRequest('Invalid content-disposition header missing name parameter');
    }

    return result;
};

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


internals.contentDispositionRegex = /^\s*form-data\s*(?:;\s*(\S.*))?$/i;

//                     RFC 2045 token: US-ASCII without space, controls and tspecials
internals.tokenRegex = /^[!#$%&'*+\-.0-9A-Z^_`a-z{|}~]+$/;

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
    const regularNames = new Map();
    const extNames = new Map();
    let previousEnd = 0;

    // The trailing alternative consumes a name that isn't followed by "=", otherwise the global scan retries from every
    // character of it and backtracks quadratically, any later start in the same run would fail the same way anyway.

    // A name can't contain ";", otherwise "a=b;filename=c" yields a ";filename" key that slips past the duplicate check.

    // A quoted value can hold a quoted-pair (RFC 822 Section 3.3), so \" doesn't end it, otherwise 'x="\"; filename=y; z=\""'
    // reads filename here and not elsewhere. We keep the backslashes as browsers send them unescaped (WHATWG HTML form-data encoding).

    // Declared here so each call gets its own lastIndex.

    //              1: name      2: *            3: ext-value                      4: quoted              5: token     skipped
    const regex = /([^\=\*\s;]+)(\*)?\s*\=\s*(?:([^;'"\s]+\'[\w-]*\'[^;\s]+)|(?:\"((?:[^"\\]|\\.)*)\")|([^;\s]*))|[^\=\*\s;]+/g;

    let param;
    while ((param = regex.exec(parameters)) !== null) {
        const [$0, $1, $2, $3, $4, $5] = param;
        const offset = param.index;

        if ($1 === undefined) {
            continue;
        }

        // Each parameter directly follows a ";" (RFC 2183 Section 2), otherwise 'name="f" filename="x"' or '; x filename="x"'
        // reads as a parameter here and as part of something else elsewhere.

        if (offset !== 0 &&
            !parameters.slice(previousEnd, offset).trimEnd().endsWith(';')) {

            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        previousEnd = offset + $0.length;

        // A name is a token (RFC 2045 Section 5.1), otherwise "fılename" reads as FILENAME once uppercased elsewhere

        if (!internals.tokenRegex.test($1) ||
            $1 === '__proto__') {

            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        // Names are case-insensitive (RFC 2045 Section 5.1), so a name only appears once as a regular value and once as an
        // ext-value (RFC 6266 Section 4.3), spelled the same both times, as we keep the sender's casing in the result.

        const lowerName = $1.toLowerCase();
        const names = $2 ? extNames : regularNames;
        const pair = ($2 ? regularNames : extNames).get(lowerName);
        if (names.has(lowerName) ||
            pair !== undefined && pair !== $1) {

            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        names.set(lowerName, $1);

        let value;

        if ($2) {
            if (!$3) {
                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }

            try {
                value = decodeURIComponent($3.slice($3.indexOf('\'', $3.indexOf('\'') + 1) + 1));
            }
            catch (err) {
                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }
        }
        else {

            // toString and other Object.prototype names read as already set, so we reject them

            if (pair === undefined &&
                result[$1] !== undefined) {

                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }

            if ($4 !== undefined) {
                value = $4;
            }
            else {

                // A plain token shaped like an ext-value, such as utf-8''a.txt, is captured as one

                value = $5 === undefined ? $3 : $5;

                // A token can't hold a quote, it's an unterminated quoted value such as "a\" that we can't read safely

                if (value.includes('"')) {
                    throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
                }
            }
        }

        // Senders must not use filename* (RFC 7578 Section 4.2), so we only accept a pair that agrees, otherwise what we
        // read depends on which one we pick.

        if (pair !== undefined) {
            if (result[$1] !== value) {
                throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
            }

            continue;
        }

        if ($1 === 'name' &&
            value === '__proto__') {

            throw Boom.badRequest('Invalid content-disposition header format includes invalid parameters');
        }

        result[$1] = value;
    }

    if (!result.name) {
        throw Boom.badRequest('Invalid content-disposition header missing name parameter');
    }

    return result;
};

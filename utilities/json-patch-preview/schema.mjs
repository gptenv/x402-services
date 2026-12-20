export const inputSchema = {
  "type": "object",
  "properties": {
    "document": {},
    "patch": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "op": {
            "type": "string",
            "enum": [
              "add",
              "remove",
              "replace",
              "test",
              "copy",
              "move"
            ]
          },
          "path": {
            "type": "string"
          },
          "from": {
            "type": "string"
          },
          "value": {}
        },
        "required": [
          "op",
          "path"
        ],
        "additionalProperties": false
      },
      "maxItems": 500
    }
  },
  "required": [
    "document",
    "patch"
  ],
  "additionalProperties": false
};

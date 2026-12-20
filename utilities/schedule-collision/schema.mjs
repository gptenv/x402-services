export const inputSchema = {
  "type": "object",
  "properties": {
    "start": {
      "type": "integer"
    },
    "end": {
      "type": "integer"
    },
    "events": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "first": {
            "type": "integer"
          },
          "every": {
            "type": "integer",
            "minimum": 1
          },
          "duration": {
            "type": "integer",
            "minimum": 1,
            "maximum": 604800
          }
        },
        "required": [
          "name",
          "first",
          "every",
          "duration"
        ],
        "additionalProperties": false
      },
      "maxItems": 100
    }
  },
  "required": [
    "start",
    "end",
    "events"
  ],
  "additionalProperties": false
};

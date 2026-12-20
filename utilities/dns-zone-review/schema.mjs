export const inputSchema = {
  "type": "object",
  "properties": {
    "before": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "value": {
            "type": "string"
          },
          "ttl": {
            "type": "integer",
            "minimum": 0
          }
        },
        "required": [
          "name",
          "type",
          "value",
          "ttl"
        ],
        "additionalProperties": false
      },
      "maxItems": 2000
    },
    "after": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "value": {
            "type": "string"
          },
          "ttl": {
            "type": "integer",
            "minimum": 0
          }
        },
        "required": [
          "name",
          "type",
          "value",
          "ttl"
        ],
        "additionalProperties": false
      },
      "maxItems": 2000
    }
  },
  "required": [
    "before",
    "after"
  ],
  "additionalProperties": false
};

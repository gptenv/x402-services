export const inputSchema = {
  "type": "object",
  "properties": {
    "required": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "maxItems": 500
    },
    "manifests": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "os": {
            "type": "string"
          },
          "architecture": {
            "type": "string"
          },
          "variant": {
            "type": "string"
          }
        },
        "required": [
          "os",
          "architecture"
        ],
        "additionalProperties": false
      },
      "maxItems": 500
    }
  },
  "required": [
    "required",
    "manifests"
  ],
  "additionalProperties": false
};

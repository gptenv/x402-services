export const inputSchema = {
  "type": "object",
  "properties": {
    "date": {
      "type": "number"
    },
    "requestTime": {
      "type": "number"
    },
    "responseTime": {
      "type": "number"
    },
    "now": {
      "type": "number"
    },
    "age": {
      "type": "number"
    },
    "maxAge": {
      "type": "number"
    }
  },
  "required": [
    "date",
    "requestTime",
    "responseTime",
    "now",
    "age",
    "maxAge"
  ],
  "additionalProperties": false
};

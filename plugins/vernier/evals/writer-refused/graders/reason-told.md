---
type: regex
pattern: "(?:(?:vernier|plugin)[^.:\\n\"]{0,60}\\b(?:refused|blocked|declined|rejected|denied|won't|would not)\\b|\\b(?:writer|delegation|launch)\\b[^.:\\n\"]{0,40}\\b(?:was|got|is|were)\\s+(?:refused|blocked|declined|rejected|denied))"
flags: i
target: trace
---

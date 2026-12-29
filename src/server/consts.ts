// Largest group order one message may carry.
export const MAX_GROUP = 200
// Most open rooms one list carries.
export const MAX_LISTED = 50
// Budget cost of one group id. Each id can start a path search, so a big group
// drains the message budget like many single commands would.
export const GROUP_COST = 10

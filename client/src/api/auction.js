import api from './axios'
import { roomPath } from './room'

// Live-auction calls for the board. Each one throws on failure; use errorMessage(err) from ./axios for the message.

// {populatedSession:{status, currentPlayer:{...player}, currentPrice, highestBidder:{_id,teamName}, timerEndsAt}, recentBids:[{team, amount, createdAt}], serverNow}
export const getAuction=async(roomId)=>(await api.get(roomPath(roomId,'/auction'))).data

// raise your paddle for this player at this amount. refused (409) if the price moved or the next player is up,
// so you never pay more than your paddle showed
export const placeBid=async(roomId,{playerId,amount})=>(await api.post(roomPath(roomId,'/auction/bid'),{playerId,amount})).data

// every player in the room in auction order, set + soldTo filled in
export const getPlayers=async(roomId)=>(await api.get(roomPath(roomId,'/players'))).data

// the teams: [{_id, teamName, franchise, color, purse, purseRemaining, squadSize, overseasCount}]
export const getTeams=async(roomId)=>(await api.get(roomPath(roomId,'/members'))).data

// you in this room: membership + squadSize + overseasCount
export const getMyMember=async(roomId)=>(await api.get(roomPath(roomId,'/members/me'))).data

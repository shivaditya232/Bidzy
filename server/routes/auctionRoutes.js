const express=require('express');
const router=express.Router();

const {startAuction,placeBid,getCurrentAuction,resetAuction,endAuction,getAuctionRounds,getAuctionRoundById}=require('../controllers/auctionController');
const {requireHost,requireTeam}=require('../middleware/roomMiddleware');
const rateLimit=require('../middleware/rateLimit');

//no human taps a paddle more than 5 times a second; this stops a script from flooding the bid endpoint.
//keyed by team (membership), so one team's script can't use up anyone else's bids
const bidLimit=rateLimit({windowMs:1000,max:5,key:(req)=>String(req.member._id),message:'Slow down: too many bids at once'});

//mounted at /api/rooms/:roomId/auction
router.post('/start',requireHost,startAuction);
router.post('/bid',requireTeam,bidLimit,placeBid);
router.post('/end',requireHost,endAuction);
router.post('/reset',requireHost,resetAuction);
router.get('/rounds',getAuctionRounds);
router.get('/rounds/:id',getAuctionRoundById);
router.get('/',getCurrentAuction);

module.exports=router;

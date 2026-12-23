const express=require('express');
const router=express.Router();
const {createRoom,joinRoom,getMyRooms,getRoom,updateRoomSettings,getMyMember,getMembers,updateMember,leaveRoom,removeMember,switchTeam,deleteRoom,getFranchises,previewRoom}=require('../controllers/roomController');
const {getMyLineup,saveLineup,getAllLineups}=require('../controllers/lineupController');
const {protect}=require('../middleware/authMiddleware');
const {loadRoomMember,requireHost,requireTeam}=require('../middleware/roomMiddleware');
const playerRoutes=require('./playerRoutes');
const setRoutes=require('./setRoutes');
const auctionRoutes=require('./auctionRoutes');

router.get('/',protect,getMyRooms);
router.post('/',protect,createRoom);
//registered before /:roomId so these words aren't read as a room id
router.post('/join',protect,joinRoom);
//public: the colours are needed on sign-up/landing pages, before anyone has logged in
router.get('/franchises',getFranchises);
router.get('/preview/:inviteCode',protect,previewRoom);
router.get('/:roomId',protect,loadRoomMember,getRoom);
router.delete('/:roomId',protect,loadRoomMember,requireHost,deleteRoom);
router.patch('/:roomId/settings',protect,loadRoomMember,requireHost,updateRoomSettings);

router.get('/:roomId/members',protect,loadRoomMember,getMembers);
router.get('/:roomId/members/me',protect,loadRoomMember,getMyMember);
//'me' before /:memberId so it isn't read as a member id
router.patch('/:roomId/members/me',protect,loadRoomMember,requireTeam,switchTeam);
router.delete('/:roomId/members/me',protect,loadRoomMember,requireTeam,leaveRoom);
router.patch('/:roomId/members/:memberId',protect,loadRoomMember,requireHost,updateMember);
router.delete('/:roomId/members/:memberId',protect,loadRoomMember,requireHost,removeMember);

//your XI (private), and everyone's XI once the auction ends
router.get('/:roomId/lineup',protect,loadRoomMember,requireTeam,getMyLineup);
router.patch('/:roomId/lineup',protect,loadRoomMember,requireTeam,saveLineup);
router.get('/:roomId/lineups',protect,loadRoomMember,getAllLineups);

//everything inside a room: check login + membership once here, then hand over to the sub-router
router.use('/:roomId/players',protect,loadRoomMember,playerRoutes);
router.use('/:roomId/sets',protect,loadRoomMember,setRoutes);
router.use('/:roomId/auction',protect,loadRoomMember,auctionRoutes);

module.exports=router;

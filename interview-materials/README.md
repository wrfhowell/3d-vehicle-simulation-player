Now that we’ve talked high-level about the design of a simulation playback system, you are going to implement an app that actually allows users to visualize their simulations and get insight into what happened in those simulations.

Specifically, **your app needs to support the following**:

* A “Youtube-like” experience – 3D visualization of simulation data\`	  
  * We have provided some example simulation data at [this S3 link](https://sim-playback-test-data.s3.us-west-2.amazonaws.com/?prefix=mcap/). Your app is expected to be able to render this simulation locally in a performant way. You may download some or all of the data to inspect it during development, but **your app must dynamically read data from S3 at playback time.** This is meant to be representative of how a real sim playback system would work. Feel free to document/talk through any challenges this leads to, and how you would productionize this in the cloud.  
  * Make sure your app computes the frame rate that it is rendering at and displays it in the FE viewer  
* Play/pause on the sim, as well as seeking to an arbitrary point in the sim  
* Viewing plots of metrics in the right sidebar  
* Rendering a map on top of the data of the vehicles moving around

**Note that we expect you to build the rendering solution yourself, and not use existing solutions for MCAP playback (e.g. foxglove). You may use frontend libraries to assist with rendering, but don’t use an out-of-the-box MCAP viewer.** 

Beyond these initial product requirements, there are a number of other features that can make this app more useful to a real user if you have extra time. These include:

* Tagging events on a simulation and where they happened, such as:  
  * turns – did the ego make a left/right turn?  
  * actor types – were there pedestrians, cars, trucks, animals, etc in the simulation?  
  * behaviors – what were the other actors doing in the simulation?  
  * Were there any collisions?  
  * *note that this can be done using heuristics – an AI-based approach to this is out of scope.*  
* Defining new, derived metrics

Some notes:

* You are free to use any tools/platforms of your choice, including AI tools. If using a loaner, your laptop comes equipped with Cursor and Claude Code if that is useful to you.  
* There may be things that are intentionally vague or misleading about the product requirements or the inputs we’ve provided you. In such cases, you should feel free to make any and all changes as you see fit.  
* You’ve been provided with the contact info of your recruiter – feel free to reach out to them if you have any questions during the implementation block.


3d scene recording for vehicle simulation 

Reqs: play 3d video see things move around

Scrub around video back and forth and see how objects move
Move world around with dragging

Lanes, roads, pedestrians, vehicles, objects

High fidelity and low latency are very important, so do buffer/bulk call to load buffer into memory for speed. 

Degree of milliseconds

Recording representing the scene moving.   Create backend and frontend  maybe end points like load recording (given id) for metadata, get map (id) for static map information (road, lanes, etc.), get currentFrame given time buffer to get list of objects and their position and a time. But change these endpoints if you have better idea.  you are a senior software engineer                                                                  README.md
Now that we’ve talked high-level about the design of a simulation playback system, you are going to implement an app that actually allows users to visualize their simulations a>

Specifically, **your app needs to support the following**:

* A “Youtube-like” experience – 3D visualization of simulation data\`
  * We have provided some example simulation data at [this S3 link](https://sim-playback-test-data.s3.us-west-2.amazonaws.com/?prefix=mcap/). Your app is expected to be able to>
  * Make sure your app computes the frame rate that it is rendering at and displays it in the FE viewer
* Play/pause on the sim, as well as seeking to an arbitrary point in the sim
* Viewing plots of metrics in the right sidebar
* Rendering a map on top of the data of the vehicles moving around

**Note that we expect you to build the rendering solution yourself, and not use existing solutions for MCAP playback (e.g. foxglove). You may use frontend libraries to assist w>

Beyond these initial product requirements, there are a number of other features that can make this app more useful to a real user if you have extra time. These include:

* Tagging events on a simulation and where they happened, such as:
  * turns – did the ego make a left/right turn?
  * actor types – were there pedestrians, cars, trucks, animals, etc in the simulation?
  * behaviors – what were the other actors doing in the simulation?
  * Were there any collisions?
  * *note that this can be done using heuristics – an AI-based approach to this is out of scope.*
* Defining new, derived metrics

Some notes:

* You are free to use any tools/platforms of your choice, including AI tools. If using a loaner, your laptop comes equipped with Cursor and Claude Code if that is useful to you>
* There may be things that are intentionally vague or misleading about the product requirements or the inputs we’ve provided you. In such cases, you should feel free to make an>
* You’ve been provided with the contact info of your recruiter – feel free to reach out to them if you have any questions during the implementation block.



Focus on bounding boxes of the simulation data first and make it works first optically. And not focus as much on the lidar sensor/camera data in the log (that adds extra complexity at first). Focus on bounding boxes, map, and metrics.
 Focus on playback performance, start and stop the simulation and metrics populate and have actual meaning.
 There can be multiple vehicles in the simulation, the metrics can be anything we find useful like speed, acceleration, yaw, other plots.   should have a web frontend and a backend.

What type of actors are in the simulation 

Create a plan for this as a senior software engineer.  Care about 
  Important: in final presentation they will ask us to present the work, what it looks like

They will want us to describe how the code works and deep understanding of the system and if it matched our system design 
